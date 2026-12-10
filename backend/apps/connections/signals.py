from django.db import transaction
from django.db.models.signals import post_delete

from .cache import invalidate_users
from .models import Connection


def connection_deleted(sender, instance, **kwargs):
    # A deleted user's connections go by cascade; the people on the other side need fresh lists
    transaction.on_commit(lambda: invalidate_users([instance.user_low_id, instance.user_high_id]))


def connect():
    post_delete.connect(connection_deleted, sender=Connection, dispatch_uid="connections-connection-delete")
