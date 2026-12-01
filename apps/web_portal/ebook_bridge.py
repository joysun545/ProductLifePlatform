"""Server-to-server E·BOOK authorization using PLDP's existing WeChat confirmation."""
import base64
import os
import secrets
from datetime import timedelta

from django.conf import settings
from django.utils import timezone
from django.utils.crypto import constant_time_compare
from django.views.decorators.cache import never_cache
from django.views.decorators.csrf import csrf_exempt
from django.views.decorators.http import require_POST

from account.services.auth_service import _wechat_token_binding, get_active_identity
from common.services.wechat_miniprogram_code import (
    WeChatMiniProgramCodeError,
    generate_miniprogram_url_link,
    generate_unlimited_miniprogram_code,
)
from . import views
from .models import WebLoginChallenge

PURPOSE = "ebook_identity"


def authorized(request):
    key = os.environ.get("EBOOK_PLDP_BRIDGE_KEY", "")
    return len(key) >= 32 and constant_time_compare(
        request.headers.get("Authorization", ""), "Bearer " + key
    )


@never_cache
@csrf_exempt
@require_POST
def start(request):
    if not authorized(request):
        return views.error("身份服务不可用。", 403)
    try:
        mobile = views.body(request).get("mobile") is True
    except ValueError as exc:
        return views.error(exc)
    token = secrets.token_hex(16)
    handle = secrets.token_hex(32)
    version = getattr(settings, "WEB_NATIVE_SCAN_ENV_VERSION",
                      os.environ.get("WEB_NATIVE_SCAN_ENV_VERSION", "release"))
    try:
        if mobile:
            link = generate_miniprogram_url_link(
                page=views.WECHAT_MOBILE_ENTRY_PAGE, token=token, env_version=version
            )
            display = {"url_link": link}
        else:
            image, mime = generate_unlimited_miniprogram_code(
                scene=token, page=views.WECHAT_LOGIN_PAGE, env_version=version
            )
            display = {"image": f"data:{mime};base64," + base64.b64encode(image).decode("ascii")}
    except WeChatMiniProgramCodeError as exc:
        return views.error(exc, 502)

    now = timezone.now()
    WebLoginChallenge.objects.filter(expires_at__lt=now - timedelta(days=1)).delete()
    WebLoginChallenge.objects.create(
        token_digest=views.digest(token),
        browser_digest=views.digest(handle),
        expires_at=now + timedelta(seconds=views.QR_SECONDS),
        principal={"purpose": PURPOSE},
    )
    return views.response({"handle": handle, **display})


def approve(pending, user, now):
    if not user.is_active or not user.wx_openid:
        return views.error("当前微信账号不可用。", 403)
    changed = pending.filter(principal__purpose=PURPOSE).update(
        user=user, binding=_wechat_token_binding(user), approved_at=now
    )
    if changed != 1:
        return views.error("微信授权已失效，请返回网页重试。", 410)
    return views.response({"return_to_browser": True})


@never_cache
@csrf_exempt
@require_POST
def redeem(request):
    if not authorized(request):
        return views.error("身份服务不可用。", 403)
    try:
        payload = views.body(request)
        handle = payload.get("handle")
    except ValueError as exc:
        return views.error(exc)
    if not views.valid_login_token(handle) or len(handle) != 64:
        return views.error("身份凭证无效。")
    now = timezone.now()
    pending = WebLoginChallenge.objects.filter(
        browser_digest=views.digest(handle), principal__purpose=PURPOSE,
        expires_at__gt=now, consumed_at__isnull=True,
    )
    challenge = pending.select_related("user").first()
    if not challenge:
        return views.error("身份凭证已失效。", 410)
    if not challenge.approved_at:
        return views.response({"state": "pending"})
    if payload.get("peek") is True:
        return views.response({"state": "approved"})
    user = challenge.user
    if not user.is_active or not user.wx_openid or not constant_time_compare(
        challenge.binding, _wechat_token_binding(user)
    ):
        return views.error("微信身份已变更，请重新授权。", 403)
    identity = get_active_identity(user)
    result = {
        "state": "approved",
        "appid": settings.WECHAT_APPID,
        "openid": user.wx_openid,
        "organization": (
            {"id": identity.organization_id, "name": identity.organization.name} if identity else None
        ),
    }
    if pending.filter(pk=challenge.pk).update(consumed_at=now) != 1:
        return views.error("身份凭证已使用。", 410)
    return views.response(result)
