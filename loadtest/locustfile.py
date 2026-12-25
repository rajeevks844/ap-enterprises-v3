from locust import HttpUser, task, between
import random


class PortalUser(HttpUser):
    wait_time = between(0.2, 1.2)

    @task(5)
    def site_bundle(self):
        self.client.get("/api/site", name="/api/site")

    @task(3)
    def track_rma(self):
        rma = random.choice(["RMA-2024-0001", "RMA-2024-0002", "RMA-2024-0003"])
        self.client.get(f"/api/rma/track/{rma}", name="/api/rma/track/:id")

    @task(2)
    def landing_page(self):
        self.client.get("/", name="/")

    @task(1)
    def readiness(self):
        self.client.get("/api/health/ready", name="/api/health/ready")
