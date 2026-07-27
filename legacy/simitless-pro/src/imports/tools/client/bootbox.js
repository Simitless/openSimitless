import bootbox from 'bootbox';

// import { bootbox } from  '/imports/tools/client/bootbox.js';
// const { bootbox } = await import('/imports/tools/client/bootbox.js');

function wrap(func, ...args){
  const type = typeof args[0];
  return new Promise((resolve, reject) => {
    try{
      func.apply(bootbox, (type == 'string')? [args[0], resolve] : ((type == 'object')? [_.extend(args[0], {callback: resolve})] : []));
    }catch(error){
      reject(error);
    }
  });
}


bootbox.asyncAlert = async (...args) => {return await wrap(bootbox.alert, ...args);}
bootbox.asyncConfirm = async (...args) => {return await wrap(bootbox.confirm, ...args);}
bootbox.asyncDialog = async (...args) => {return await wrap(bootbox.dialog, ...args);}
bootbox.asyncPrompt = async (...args) => {return await wrap(bootbox.prompt, ...args);}


export { bootbox };
