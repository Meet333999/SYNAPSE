import torch
from app.predictor import TftInferenceService

service = TftInferenceService.__new__(TftInferenceService)

dummy_data = []
for i in range(72):
    dummy_data.append({
        "time_idx": i, "open": 68000.0, "high": 68200.0, "low": 67900.0, "close": 68100.0, 
        "volume": 1234.5, "market_volume": 998877.6, "market_regime": "bull"
    })

df = service._to_dataframe("BTCUSDT", dummy_data)
dataset = service._make_dataset(df)

from pytorch_forecasting import TemporalFusionTransformer

model = TemporalFusionTransformer.from_dataset(
    dataset,
    hidden_size=128,
    hidden_continuous_size=32,
    attention_head_size=4,
    dropout=0.1,
    learning_rate=0.03
)

ckpt_path = 'c:/Users/mistr/Desktop/work_till_now_2/SYNAPSE/models/tft_final_full_state.ckpt'
d = torch.load(ckpt_path, map_location='cpu')

try:
    model.load_state_dict(d['model_state_dict'])
    print("SUCCESS: loaded state dict!")
except Exception as e:
    import traceback
    with open("load_error.txt", "w", encoding="utf-8") as f:
        f.write(str(e) + "\n\n")
        f.write(traceback.format_exc())
    print("ERROR written to load_error.txt")

