from django.tasks import task

from apps.connections.services import apply_ended_occasions

from .services import deactivate_finished


@task
def sweep_finished_occasions():
    """Frees the attendees of every ended or cancelled occasion and counts the connections of every ended one.

    Both steps skip what's already done, so a job that runs early (its end moved later) or twice is harmless.
    """
    deactivate_finished()
    apply_ended_occasions()
