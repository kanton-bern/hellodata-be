"""hd-monitor canary DAG (opt-in, `config.airflow.canary.enabled`).

hd-monitor triggers this DAG through the REST API every 15 minutes and measures
trigger -> queued -> running -> success. It is the only end-to-end proof that the
scheduler schedules, the executor starts a task pod (Airflow 3) or a Celery worker runs
the task (Airflow 2), and the task finishes.

The DAG does nothing: no connections, no variables, no data. It has no schedule (it only
runs when hd-monitor triggers it).

Install: put this file into the standard DAGs of the Airflow image (hellodata-standard-dags)
or into the DAG folder of each business domain. Works with Airflow 2.8 and 3.x.
"""

from datetime import datetime, timedelta

try:  # Airflow 3
    from airflow.providers.standard.operators.bash import BashOperator
    from airflow.sdk import DAG
except ImportError:  # Airflow 2
    from airflow import DAG
    from airflow.operators.bash import BashOperator

# The Capsule ResourceQuota rejects pods without requests. KubernetesExecutor (Airflow 3)
# applies this to the task pod; the CeleryExecutor (Airflow 2) ignores it.
try:
    from kubernetes.client import models as k8s

    EXECUTOR_CONFIG = {
        "pod_override": k8s.V1Pod(
            spec=k8s.V1PodSpec(
                containers=[
                    k8s.V1Container(
                        name="base",
                        resources=k8s.V1ResourceRequirements(
                            requests={"cpu": "50m", "memory": "128Mi"},
                            limits={"memory": "256Mi"},
                        ),
                    )
                ]
            )
        )
    }
except ImportError:
    EXECUTOR_CONFIG = {}

with DAG(
    dag_id="hd_monitor_canary",
    description="Triggered by hd-monitor to check that scheduling works end to end",
    schedule=None,
    start_date=datetime(2026, 1, 1),
    catchup=False,
    max_active_runs=2,
    dagrun_timeout=timedelta(minutes=30),
    is_paused_upon_creation=False,
    tags=["hd-monitor", "monitoring", "HelloDATA_standard"],
    default_args={"retries": 0, "owner": "hellodata"},
) as dag:
    # Not an EmptyOperator: the scheduler marks those successful without the executor.
    BashOperator(task_id="canary", bash_command="true", executor_config=EXECUTOR_CONFIG)
