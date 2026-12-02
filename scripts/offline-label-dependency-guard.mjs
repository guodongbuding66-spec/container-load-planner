// Optional isolated offline benchmark ONLY. Missing label encoders throw if called.
// Never use for application builds, label tests or production.
export async function resolve(specifier, context, next) {
  if (specifier==='qrcode'||specifier==='@bwip-js/generic') {
    try {return await next(specifier,context)} catch(e) {
      if(e.code!=='ERR_MODULE_NOT_FOUND')throw e;
      const source='const unavailable=()=>{throw new Error("Unavailable label encoder: '+specifier+'")};export default {create:unavailable,raw:unavailable};';
      return {url:'data:text/javascript,'+encodeURIComponent(source),shortCircuit:true};
    }
  }
  return next(specifier,context);
}
