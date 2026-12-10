from django.db import migrations
from django.tasks import TaskResultStatus

OLD_DEACTIVATE_TASK = "apps.occasions.tasks.deactivate_finished_attendances"
OLD_CONNECTIONS_TASK = "apps.connections.tasks.apply_occasion_connections"
SWEEP_TASK = "apps.occasions.tasks.sweep_finished_occasions"


def point_queued_jobs_at_the_sweep(apps, schema_editor):
    """Jobs queued before the two end-of-occasion tasks were merged name task paths that no longer exist.

    Every old connections job was queued next to a deactivate job due at the same time, and the sweep now counts
    connections too, so the deactivate jobs become sweeps (keeping when they run) and the connections jobs go.
    """
    DBTaskResult = apps.get_model("django_tasks_database", "DBTaskResult")
    queued_jobs = DBTaskResult.objects.filter(status=TaskResultStatus.READY)
    queued_jobs.filter(task_path=OLD_DEACTIVATE_TASK).update(task_path=SWEEP_TASK)
    queued_jobs.filter(task_path=OLD_CONNECTIONS_TASK).delete()


class Migration(migrations.Migration):
    dependencies = [
        ("occasions", "0008_occasion_template_images"),
        ("django_tasks_database", "0021_conditional_partial_index_ordering"),
    ]

    operations = [migrations.RunPython(point_queued_jobs_at_the_sweep, migrations.RunPython.noop)]
