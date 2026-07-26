import { Meteor } from 'meteor/meteor';
import { Workspaces } from '/imports/database/collections/workspaces.js';
import { Applications } from '/imports/database/collections/applications.js';
import { WebApp } from 'meteor/webapp';
import { Locale } from '/imports/locales/';
import { genSEOTags } from '/imports/tools/seoBuilder.js';

// //console.log("LOAD SEO SERVER");
WebApp.connectHandlers.use(function (req, res, next){
    // console.log("ADD SERVER SIDE SEO", {req, res, context: this});
    const ServerSEOTagsHandler = {
      addMeta(info) { this._addTag(info, 'meta'); },
      addLink(info) { this._addTag(info, 'link'); },
      setTitle(title) { req.dynamicHead = (req.dynamicHead || "") + '<title>'+title+'</title>'; },
      addLdJsonScript(jsonObj) {
        req.dynamicHead = (req.dynamicHead || "") + `   <script type="application/ld+json" simtag="1">${JSON.stringify(jsonObj)}</script>`;
      },
      _addTag(info, tag) {
        let props = "";
        for (let key in info) {
          props += `${key}="${info[key]}" `;
        }
        const meta = `    <${tag} ${props}simtag="1" />`;
        req.dynamicHead = (req.dynamicHead || "") + meta;
      },
    };
    // rough way of getting url info
    let app = undefined; let ws = undefined;
    const splitUrl = req.url.split('/');
    const appIdentifierPos = splitUrl.indexOf('a');
    const appId = splitUrl[appIdentifierPos+1];
    if(appIdentifierPos >= 0) app = appId && Applications.findFromUrlId(appId) || undefined;
    if(!app){
      const wsIdentifierPos = splitUrl.indexOf('w');
      const wsId = splitUrl[wsIdentifierPos+1]
      if(wsIdentifierPos >= 0) ws = wsId && Workspaces.findFromUrlId(wsId) || undefined;
    }
    const lang = !!~Locale.availableLanguages.indexOf(splitUrl[1]) && splitUrl[1] || Locale.defaultLanguage;
    const url = '/'+splitUrl.splice(2).join('/');
    // console.log("GENERATE SEO TAGS", {app, ws, lang, url});
    genSEOTags(ServerSEOTagsHandler, {app, ws, lang, url});

    next();
  });
