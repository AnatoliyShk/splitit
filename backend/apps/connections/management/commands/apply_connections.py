from django.core.management.base import BaseCommand
from django.db import transaction

from apps.connections.models import Connection
from apps.connections.services import apply_ended_occasions
from apps.occasions.models import Occasion


class Command(BaseCommand):
    help = "Count connections for every ended occasion that hasn't been counted yet."

    def add_arguments(self, parser):
        parser.add_argument(
            "--rebuild",
            action="store_true",
            help="Delete all connections and count every ended occasion again.",
        )

    def handle(self, *args, rebuild=False, **options):
        if rebuild:
            with transaction.atomic():
                Connection.objects.all().delete()
                Occasion.objects.update(connections_applied_at=None)
        applied = apply_ended_occasions()
        self.stdout.write(f"Counted connections for {applied} occasion(s).")
