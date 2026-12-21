export async function inferPart(run, chunk, source, target) {
  const input=run.tokenizer(chunk,{truncation:false,padding:false});
  if(input.input_ids.dims.at(-1)>450)throw Error('Одной части не хватает места в модели. Раздели этот фрагмент.');
  const opts={src_lang:source,tgt_lang:target,max_new_tokens:384,num_beams:1};
  const r=await run(chunk,opts);
  const t=r?.[0]?.translation_text?.trim();
  if(t&&run.tokenizer(t,{truncation:false,padding:false}).input_ids.dims.at(-1)>=382)
    throw Error('Модель достигла лимита ответа. Раздели текст на меньшие части.');
  return t;
}
