# FastAPI TFT Inference Service

This service exposes a production-style TFT inference API used by SYNAPSE.

## Model + Dataset Contract

The inference dataset mirrors training configuration exactly:

- `group_ids=["symbol"]`
- `target="close"`
- `max_encoder_length=48`
- `max_prediction_length=24`
- `static_categoricals=["symbol"]`
- `time_varying_known_reals=["time_idx"]`
- `time_varying_known_categoricals=["market_regime"]`
- `time_varying_unknown_reals=["open","high","low","volume","market_volume","close"]`
- `target_normalizer=GroupNormalizer(groups=["symbol"], transformation="log")`

## Checkpoint

Default checkpoint path:

`/models/tft_final_full_state.ckpt`

Override with:

`TFT_CHECKPOINT_PATH=/absolute/path/to/tft_final_full_state.ckpt`

## Run

```bash
cd backend/fastapi_tft
python -m venv .venv
.venv\Scripts\activate
pip install -r requirements.txt
cd C:\Users\mistr\Desktop\work_till_now_2\SYNAPSE\backend\fastapi_tft
uvicorn app.main:app --host 0.0.0.0 --port 8000
```

## Endpoints

- `GET /health`
- `POST /predict`

### POST /predict payload

```json
{
  "symbol": "BTCUSDT",
  "data": [
    {
      "time_idx": 0,
      "open": 68000.0,
      "high": 68200.0,
      "low": 67900.0,
      "close": 68100.0,
      "volume": 1234.5,
      "market_volume": 998877.6,
      "market_regime": "bull"
    }
  ]
}
```

Notes:

- Requires at least 48 rows.
- Returns median forecast, quantile bands, trend, and confidence.
- Model is loaded once at process startup.
