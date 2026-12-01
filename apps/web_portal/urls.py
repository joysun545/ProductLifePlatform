from django.urls import path
from . import ebook_bridge, views
from . import merchant_accounts
urlpatterns=[
 path("merchant-accounts/",merchant_accounts.workbench,name="merchant_accounts"),
 path('',views.workbench,name='workbench'),
 path('api/ebook/start/',ebook_bridge.start,name='ebook_start'),
 path('api/ebook/redeem/',ebook_bridge.redeem,name='ebook_redeem'),
 path('api/start/',views.start,name='start'),
 path('api/approve/',views.approve,name='approve'),
 path('api/status/',views.status,name='status'),
 path('api/session/',views.session_info,name='session'),
 path('api/cancel/',views.cancel,name='cancel'),
 path('api/logout/',views.logout,name='logout'),
]
