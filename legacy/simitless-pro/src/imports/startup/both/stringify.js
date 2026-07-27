import stringify from 'json-stringify-safe'

if(!JSON._old_stringify){
  JSON._old_stringify = JSON.stringify;
  JSON.stringify = function(...args){
    console.log("STRINGIFY FROM ", new Error().stack().split('\n')[1]);
    try{
      stringify(...args);
    }catch(error){
      console.error("STRINGIFY ERROR", error);
      throw new Error("STRINGIFY ERROR");
    }
  }

}
