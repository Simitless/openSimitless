import { SystemFields } from '/imports/tools/systemfields.js';
import { TypeFunctions } from '/imports/app/server/methodsTypes.js';
import { AppsFunctions } from '/imports/app/server/methodsApplications.js';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Types } from '/imports/database/collections/types.js';
import { Applications } from '/imports/database/collections/applications.js';
import { Locale } from '/imports/locales/';

async function createBasicsMainTypeHolder(adminUser, workspace, basicsAppId){
  const basicsTypeHolder = Types.findOne({basics: "modelsHolder"}, {fields: {_id: 1}});
  if(basicsTypeHolder){
    await createBasicFields(adminUser, workspace, basicsAppId, basicsTypeHolder._id);
  }else{
    await createBasicFields(adminUser, workspace, basicsAppId, await TypeFunctions.createType(
      null, // SERVER CALL
      adminUser,
      null, //parentId
      null, //followingId
      "table",
      {appId: basicsAppId, orgId: workspace._id, basics: "modelsHolder", name: "Basic Fields"}
    ));
  }
}

async function createBasicFields(adminUser, workspace, basicsAppId, basicsTypeHolder){
  for(let field of SystemFields.fields){
    if(field.type != 'link' && field.code){
      const texts = _.object(_.unique(Locale.availableLanguages.map((l)=>{ return l.split("-")[0]})).map(
        lang => [lang, {
          name: Locale.translate('fields_name_'+field.code, {}, lang),
          desc: Locale.translate('fields_desc_'+field.code, {}, lang)
        }]
      ));

      if(texts){
        if(!Types.findOne({basics: field.code, model: true}, {fields: {_id: 1}})){
          await TypeFunctions.createType(
            "SERVER CALL",
            adminUser,
            basicsTypeHolder, //parentId
            null, //followingId
            field.code,
            {
              appId: basicsAppId,
              orgId: workspace._id,
              basics: field.code,
              model: true,
              i18n: texts,
            }
          )
        }
      }
    }
  }
}

Meteor.startup(async function(){
  console.log("PERFORM BASICS TYPE CREATION ON STARTUP");
  const admin = Meteor.users.findOne({username: "admin"}, {fields: {_id: 1, username: 1}});
  if(admin){
    const adminUser = admin._id;
    const workspace = Workspaces.findOne({urlid: "templates"}, {fields: {_id: 1}});
    const basicsApp = Applications.findOne({urlid: "templates-basics"}, {fields: {_id: 1}});
    if(adminUser && workspace){
      await createBasicsMainTypeHolder(adminUser, workspace,
         (basicsApp && basicsApp._id) || AppsFunctions.createApplication(
          "SERVER CALL",
          Meteor.users.findOne({username: "admin"}, {fields: {_id: 1, username: 1}})._id,
          "Basics",
          Workspaces.findOne({urlid: "templates"}, {fields: {_id: 1}})._id
        )._id
      );
    }else console.error("NO TEMPLATE EXISTING IN DATABASE AT ALL");
  }
  console.log("BASICS TYPE CREATION DONE");
});
