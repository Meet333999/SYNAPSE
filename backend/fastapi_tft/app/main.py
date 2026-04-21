from __future__ import annotations

import sys
from pathlib import Path

from fastapi import FastAPI, HTTPException

repo_root = Path(__file__).resolve().parents[3]
if str(repo_root) not in sys.path:
    sys.path.insert(0, str(repo_root))

from .predictor import TftInferenceService
from .schemas import PredictRequest, PredictResponse
from backend.services.news_service import router as news_router

app = FastAPI(title="SYNAPSE TFT Inference Service", version="1.0.0")
predictor = TftInferenceService()

app.include_router(news_router)


@app.get("/health")
def health() -> dict:
    return {"status": "ok", "device": predictor.device}


@app.post("/predict", response_model=PredictResponse)
def predict(request: PredictRequest) -> PredictResponse:
    try:
        result = predictor.predict(
            symbol=request.symbol.upper(),
            data=[item.model_dump() for item in request.data],
        )
        return PredictResponse(
            prediction=result["prediction"],
            trend=result["trend"],
            confidence=result["confidence"],
            quantiles=result["quantiles"],
            timestamp=PredictResponse.now_timestamp(),
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except FileNotFoundError as exc:
        raise HTTPException(status_code=500, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Inference failed: {exc}") from exc
