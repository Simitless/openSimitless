import { DataOut }  from '/imports/data/export/dataOut.js';
import fileSaver from 'file-saver';
import JSZip from 'jszip';

export async function exportAppDataToFile(app, options){
  try { // Feature is available check
    const isFileSaverSupported = !!new Blob;
  } catch (e) {
    const {default: toastr} = await import('/imports/tools/client/toastr.js');
    toastr.error(Locale.translate('not_supported'));
    return;
  }

  const fileName = DataOut.fileName(app,"simitless.zip",app);
  const zip = new JSZip();

  const checkFetchFile = r => {
      if (r.status === 200) return r.blob();
      else return Promise.reject(new Error(r.statusText));
  }

  const getAndSaveFile = async function(folder, fileObject){
    try{
      if(fileObject && fileObject.key){
        folder.file(fileObject.key, fetch(await Meteor.callAsync("getSignedUrl", fileObject.key)).then(checkFetchFile));
        if(fileObject.tn){ // if there are thumbnails, save them too
          for (let k = 0; k < fileObject.tn.length; k++) {
            const tnFileObject = fileObject.tn[k];
            folder.file(tnFileObject.key, fetch(await Meteor.callAsync("getSignedUrl", tnFileObject.key)).then(checkFetchFile));
          }
        }
      }
    }catch(fileError){
      console.error("Error retrieving a file", fileError, fileObject);
    }
  }

  let zipFilesFolder = null;

  const appData = await Meteor.callWithLockAsync("exportApplication", app._id, options);
  console.log({appData});
  if(appData && appData.application && appData.application._id){
    zip.file('structure.json', new Blob([JSON.stringify(appData, null, options.beautifyCode && '\t' || null)]));

    if(options.inclData && appData.meta.typesObjectsList.length > 0){
      const zipDataFolder = zip.folder("data");
      for (let i = 0; i < appData.meta.typesObjectsList.length; i++) {
        const typeId = appData.meta.typesObjectsList[i];
        const dataObjects = await Meteor.callWithLockAsync("exportApplicationData", typeId);
        zipDataFolder.file(typeId+".json", new Blob([JSON.stringify(dataObjects, null, options.beautifyCode && '\t' || null)]));

        if(options.inclFiles){
          const fullExportType = _.findWhere(appData.types, {_id: typeId});
          const dataTypeIds = _.intersection(fullExportType.sub, appData.meta.filesTypes);
          if(dataTypeIds.length > 0){
            if(!zipFilesFolder) zipFilesFolder = zip.folder("files");
            const typesFolder = zipFilesFolder.folder('types');
            for (let i = 0; i < dataTypeIds.length; i++) {
              const dataTypeId = dataTypeIds[i];
              const dataTypeFolder = typesFolder.folder(dataTypeId);
              for (let j = 0; j < dataObjects.length; j++) {
                await getAndSaveFile(dataTypeFolder, dataObjects[j][dataTypeId]); //  get File and add it to zip
              }
            }
          }
        }
      }
    }

    if(options.inclFiles){
      //get hosted files from
      if(appData.application && appData.application.icon && appData.application.icon.url){
        if(!zipFilesFolder) zipFilesFolder = zip.folder("files");
        const appFolder = zipFilesFolder.folder('application');
        await getAndSaveFile(appFolder, appData.application.icon);
      }

      if(appData.landings && appData.landings.length > 0){
        if(!zipFilesFolder) zipFilesFolder = zip.folder("files");
        const landingFolder = zipFilesFolder.folder('landings');
        //appData.landings.image
        for (var i = 0; i < appData.landings.length; i++) {
          await getAndSaveFile(landingFolder, appData.landings[i].image);
        }
      }

      if(appData.product && appData.product.length > 0){
        if(!zipFilesFolder) zipFilesFolder = zip.folder("files");
        const productsFolders = zipFilesFolder.folder('products');
        //appData.product.icon
        for (var i = 0; i < appData.product.length; i++) {
          await getAndSaveFile(productsFolders, appData.product[i].icon);
        }
      }
    }

    // const currentDate = new Date().getTime();
    fileSaver.saveAs(await zip.generateAsync({
      type: 'blob',
      compression: "DEFLATE",
      compressionOptions: {
        level: 9
      }
    }), fileName)

  }else{
    const {default: toastr} = await import('/imports/tools/client/toastr.js');
    toastr.warning("No data to export");
  }

}
