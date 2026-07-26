const alreadyLoaded = {};

//console.log("LOAD dynamicImportsRegistry");

export default async function importModule(moduleId){
  if(!alreadyLoaded[moduleId]){
    alreadyLoaded[moduleId] = await fetchModule(moduleId) || true; // record true if the module is not returned but just globaly loaded so that we know we already have it at a later point
    // if(Meteor.isDevelopment){ console.log("DYNAMIC MODULE IMPORT",  moduleId, alreadyLoaded[moduleId])}
  }
  return alreadyLoaded[moduleId];
}

async function fetchModule(moduleId){
  switch(moduleId.split('.')[0]){
    case 'inputs': return await (await import('./inputsRegistry.js')).default(moduleId);
    case 'object': return await (await import('./objectsRegistry.js')).default(moduleId);
    case 'template': return await (await import('./templatesRegistry.js')).default(moduleId);
    case 'view': return await (await import('./viewsRegistry.js')).default(moduleId);
    case 'stats': return await (await import('./statsRegistry.js')).default(moduleId);

    case 'error404':       return await import('/imports/components/client/404.js');
    case 'welcome':        return await import('/imports/components/client/welcome.js');
    case 'homebackground': return await import('/imports/app/client/homebackground.js');

    default: throw new Meteor.Error("Unknown dynamic module, cannot import.", {moduleId: JSON.stringify(moduleId)}); // alreadyLoaded is not set as we throw an error
  }
}
