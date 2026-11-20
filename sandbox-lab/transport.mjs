// Runtime-portable transport guards; budgets here belong to the lab fixture.
export class InputError extends Error {
  constructor(status, code) { super(code); this.status=status; this.code=code; }
}
export async function boundedBytes(request, limit) {
  if(!request.body)return new Uint8Array();
  const reader=request.body.getReader(),chunks=[];let size=0;
  try {
    for(;;){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;
      if(size>limit){await reader.cancel();throw new InputError(413,'PAYLOAD_TOO_LARGE')}
      chunks.push(value);
    }
  }finally{reader.releaseLock()}
  const bytes=new Uint8Array(size);let offset=0;
  for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.byteLength}
  return bytes;
}
export async function boundedText(request, limit) {
  const bytes=await boundedBytes(request,limit);
  try{return new TextDecoder('utf-8',{fatal:true}).decode(bytes)}
  catch{throw new InputError(400,'MALFORMED_JSON')}
}
export const validUUID=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
