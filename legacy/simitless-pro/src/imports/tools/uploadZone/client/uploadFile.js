import { Meteor } from 'meteor/meteor';
import { Locale } from '/imports/locales/';
import { promisify } from '/imports/tools/promisify.js';
import FileTools from '/imports/tools/uploadZone/lib/fileTools.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import delay from '/imports/tools/delay.js';


async function processUploadError(error, progressBars, processing, directive){
  if(error) console.log("processUploadError", error, Slingshot.getRestrictions(directive));
  if(error && error.error == "Upload denied" && !!~error.reason.indexOf("is not one of the followed allowed file types")){
    const allowedFiles = Slingshot.getRestrictions(directive).allowedFileTypes;
    const {default: toastr} = await import('/imports/tools/client/toastr.js');
    toastr.error(Locale.translate('error_5153', {file_types: allowedFiles && allowedFiles.join(", ") || "..."}));
    await delay(100);
    processing.set(false);
    progressBars.unset();
  }else return null; // return null if not processed to indicate no error has been handled
  return error;
}

export async function uploadFile(file, slingshotDirective, authorizationContext, compressImage, thumbnailImage, afterUpload, progressBars, processing){
  console.log("uploadFile", {file, slingshotDirective, authorizationContext, compressImage, thumbnailImage, afterUpload, progressBars, processing});
  const slingshotFile = new Slingshot.Upload(slingshotDirective, authorizationContext);

//TODO generate thumbnail for video too https://stackoverflow.com/questions/23640869/create-thumbnail-from-video-file-via-file-input

  if(compressImage && file.type.match(/image.*/) && !file.type.match(/image\/gif/)) {  /*(file.type.match(/image\/(jpeg)|(jpg)/))*/
      const slingshotTn = new Slingshot.Upload(slingshotDirective, authorizationContext);
      const compressed = await FileTools.compressImage(file, compressImage);
      const thumbnail = await FileTools.compressImage(file, thumbnailImage);
      progressBars && progressBars.push(slingshotFile);
      try{
        const url = await promisify(slingshotFile.send, this)(compressed.file);
        const key = _.findWhere(slingshotFile.instructions.postData, { name: "key" }).value;
        progressBars && progressBars.push(slingshotTn);

        try{
          const tnUrl = await promisify(slingshotTn.send, this)(thumbnail.file)
          const tnKey = _.findWhere(slingshotTn.instructions.postData, { name: "key" }).value;
          const imageData = {
            name: compressed.file.name,
            size: compressed.file.size,
            type: compressed.file.type,
            lastModified: file.lastModified,
            url: url,
            key: key,
            sizes: compressed.sizes,
            width: compressed.width,
            height: compressed.height,
            ratioX: compressed.ratioX,
            ratioY: compressed.ratioY,
            tn: [{
              name: thumbnail.file.name,
              size: thumbnail.file.size,
              type: thumbnail.file.type,
              lastModified: thumbnail.file.lastModified,
              url: tnUrl,
              key: tnKey,
              sizes: thumbnail.sizes,
              width: thumbnail.width,
              height: thumbnail.height,
              ratioX: thumbnail.ratioX,
              ratioY: thumbnail.ratioY,
            }],
          };
          await afterUpload(imageData);
          if(authorizationContext.wsId){
            Meteor.callWithLock("updateFileQuotaUse", slingshotDirective, authorizationContext, parseInt(thumbnail.file.size) + parseInt(compressed.file.size));
            processing && processing.set(false);
          }
        }catch(error){
          await processUploadError(error, progressBars, processing, slingshotDirective);
          processError(error,285);
        }

      }catch(error){
        await processUploadError(error, progressBars, processing, slingshotDirective) ;
        processError(error,284);
      }
  } else if (file.type.match(/image.*/) && !file.type.match(/image\/gif/)) {
    const slingshotTn = new Slingshot.Upload(slingshotDirective, authorizationContext);
    const thumbnail = await FileTools.compressImage(file, thumbnailImage);

    progressBars && progressBars.push(slingshotFile);
    try{
      const url = await promisify(slingshotFile.send, this)(file)

      const key = _.findWhere(slingshotFile.instructions.postData, { name: "key" }).value;
      progressBars && progressBars.push(slingshotTn);
      try{
        const tnUrl = await promisify(slingshotTn.send, this)(thumbnail.file);

        const tnKey = _.findWhere(slingshotTn.instructions.postData, { name: "key" }).value;
        await afterUpload({
          name: file.name,
          size: file.size,
          type: file.type,
          lastModified: file.lastModified,
          url: url,
          key: key,
          tn: [{
            name: thumbnail.file.name,
            size: thumbnail.file.size,
            type: thumbnail.file.type,
            lastModified: thumbnail.file.lastModified,
            url: tnUrl,
            key: tnKey,
            sizes: thumbnail.sizes,
            width: thumbnail.width,
            height: thumbnail.height,
            ratioX: thumbnail.ratioX,
            ratioY: thumbnail.ratioY,
          }],
        });
        if(authorizationContext.wsId){
          Meteor.callWithLock("updateFileQuotaUse", slingshotDirective, authorizationContext, parseInt(thumbnail.file.size) + parseInt(file.size));
          processing && processing.set(false);
        }
      }catch(error){
        await processUploadError(error, progressBars, processing, slingshotDirective);
        processError(error,288);
      }
    }catch(error){
      await processUploadError(error, progressBars, processing, slingshotDirective);
      processError(error,286);
    }
  } else {
    progressBars && progressBars.push(slingshotFile);
    try{
      const url = await promisify(slingshotFile.send, this)(file);
      await afterUpload({
        name: file.name,
        size: file.size,
        type: file.type,
        lastModified: file.lastModified,
        url: url,
        key: _.findWhere(slingshotFile.instructions.postData, { name: "key" }).value
      });
      if(authorizationContext.wsId){
        Meteor.callWithLock("updateFileQuotaUse", slingshotDirective, authorizationContext, parseInt(file.size));
        processing && processing.set(false);
      }
    }catch(error){
      await processUploadError(error, progressBars, processing, slingshotDirective);
      processError(error,289);
    }
  }
}
