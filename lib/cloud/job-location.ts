// Shared by the Pages relay and Node handler. Only an opaque job ID and the
// selected representation are permitted in a public URL.
export function jobLocation(request:Request){
  const query=new URL(request.url).searchParams;
  if(request.method==="POST")return query.size===0?{id:"",view:"status"}:null;
  const id=query.get("id"),view=query.get("view")??"status";
  if(!id||!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(id)||
    !["status","result","audit"].includes(view)||query.getAll("id").length!==1||query.getAll("view").length>1||
    (request.method==="DELETE"&&view!=="status")||[...query.keys()].some(k=>k!=="id"&&k!=="view"))return null;
  return {id,view};
}
