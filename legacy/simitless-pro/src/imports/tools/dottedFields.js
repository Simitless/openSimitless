export const DottedFields = {  // import { DottedFields } from '/imports/tools/dottedFields.js';
  set: function(obj, field, value){
    const fields = field.split('.');
    let objtmp = obj;
    if(fields.length > 1){
      for(let i=0; i<fields.length-1;i++){
        if(! (objtmp && (fields[i] in objtmp))){
          objtmp[fields[i]] = {};
        }
        objtmp = objtmp[fields[i]];
      }
    }
    objtmp[fields[fields.length-1]] = value;
  },
  get: function(obj, field){
    const fields = field.split('.');
    let objtmp = obj;
    for(let i=0; i<fields.length;i++){
      if(objtmp && (fields[i] in objtmp)){
        objtmp = objtmp[fields[i]];
      }else{
        return null; // return null if not found, don't return the parent level object as it was before without this line...
      }
    }
    return objtmp;
  },
  has: function(obj, field){
    const fields = field.split('.');
    let objtmp = obj;
    for(let i=0; i<fields.length;i++){
      if(objtmp && (fields[i] in objtmp)){
        objtmp = objtmp[fields[i]];
      }else{
        return false; // return null if not found, don't return the parent level object as it was before without this line...
      }
    }
    return true;
  },
}
