const number = { type: 'number' };
const string = { type: 'string' };
const list = items => ({ type: 'array', items });
const object = properties => ({
  type: 'object', properties, required: Object.keys(properties), additionalProperties: false,
});

const schemas = {
  skeleton: object({ bones: list(object({
    name: string, parent: { type: 'integer' }, x: number, y: number, endX: number, endY: number,
  })) }),
  animation: object({
    name: string, duration: number,
    tracks: list(object({ bone: string, keys: list(object({ time: number, value: number })) })),
  }),
};
const instructions = {
  skeleton: 'Suggest 1 to 24 connected 2D bones for the attached artwork. Use normalized image coordinates from 0 to 1, with top left as origin. Each bone has a start (x,y) and endpoint (endX,endY). A parent is an earlier zero-based bone index or -1 for the attachment bone. Use concise anatomical names.',
  animation: 'Draft a 2D rotation animation for the request using the supplied skeleton. Use exact bone IDs, absolute local rotation degrees, time in seconds, one track per bone and distinct ascending key times. Use a duration of 0.1 to 30 seconds and at most 32 keys per track. Make first and last poses match when a loop is requested.',
};

export async function requestDraft(input, apiKey, model = 'gpt-4.1-mini', send = fetch) {
  const { kind, image, prompt, bones } = input ?? {};
  if (!Object.hasOwn(schemas, kind)) throw Error('Unknown draft type');
  let content;
  if (kind === 'skeleton') {
    if (typeof image !== 'string' || !/^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/.test(image)) {
      throw Error('Attach a PNG, JPEG, or WebP image first');
    }
    content = [{ type: 'input_image', image_url: image, detail: 'auto' }];
  } else {
    if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 1000 ||
        !Array.isArray(bones) || !bones.length || bones.length > 100) throw Error('Invalid animation request');
    content = [{ type: 'input_text', text: JSON.stringify({ prompt, bones }) }];
  }
  if (!apiKey) throw Error('Set OPENAI_API_KEY before starting the editor to use AI drafts');
  const response = await send('https://api.openai.com/v1/responses', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + apiKey, 'Content-Type': 'application/json' },
    signal: AbortSignal.timeout(60000),
    body: JSON.stringify({
      model, instructions: instructions[kind], store: false, max_output_tokens: 6000,
      input: [{ role: 'user', content }],
      text: { format: { type: 'json_schema', name: kind, schema: schemas[kind], strict: true } },
    }),
  });
  if (!response.ok) throw Error('OpenAI request failed (' + response.status + ')');
  const result = await response.json();
  const output = result.output?.filter(item => item.type === 'message')
    .flatMap(item => item.content).find(item => item.type === 'output_text')?.text;
  if (result.status !== 'completed' || !output) throw Error('The model did not return a complete draft');
  return JSON.parse(output);
}
