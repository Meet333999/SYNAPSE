import torch
from pprint import pprint

ckpt_path = 'c:/Users/mistr/Desktop/work_till_now_2/SYNAPSE/models/tft_final_full_state.ckpt'
d = torch.load(ckpt_path, map_location='cpu')

with open('ckpt_info.txt', 'w', encoding='utf-8') as f:
    f.write(f"Type of loaded object: {type(d)}\n")
    if isinstance(d, dict):
        f.write(f"Keys: {d.keys()}\n")
        if 'model_state_dict' in d:
            state = d['model_state_dict']
            f.write("\nFirst 10 keys in model_state_dict:\n")
            keys = list(state.keys())
            for k in keys[:10]:
                f.write(f"{k}: {state[k].shape}\n")
            
            # Find any parameter that can give us hidden size
            for k in keys:
                if 'output_layer' in k or 'attention' in k:
                    f.write(f"{k}: {state[k].shape}\n")
            
        if 'hyper_parameters' in d:
            f.write("\nHyperparameters found!\n")
            f.write(pprint.pformat(d['hyper_parameters']))
        else:
            f.write("\nNo hyper_parameters in dict.\n")
