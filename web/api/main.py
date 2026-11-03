from fastapi import FastAPI

app = FastAPI(title="POSTURE API")

@app.get("/health")
def health():
    return {"status": "ok"}
