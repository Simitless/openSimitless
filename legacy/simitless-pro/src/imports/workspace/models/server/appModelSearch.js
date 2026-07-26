import { Applications } from '/imports/database/collections/applications.js';
import { UsersActions } from '/imports/database/collections/usersActions.js';
import SearchSource from '/imports/tools/searchsource/server/';

SearchSource.defineSource('appModels', function(searchText, optionsFromClient) {
  const before = new Date();
  const query = { model: true };
  const options = {
  };
  const baseSearchOptions = {
    limit: (optionsFromClient.limit && (optionsFromClient.limit < 1000) && (optionsFromClient.limit > 0))? optionsFromClient.limit: 15,
    skip: (optionsFromClient.skip && optionsFromClient.skip > 0)? optionsFromClient.skip: 0,
    fields: {urlid: 1, orgId: 1, on: 1, lang: 1, langs: 1, i18n:1, icon: 1, color: 1, model: 1, modelUse: 1, score: 1},
  };

  const categories = optionsFromClient.categories;
  const lang = optionsFromClient.lang && optionsFromClient.lang.split("-")[0];

  const catKey = 'i18n.'+lang+'.tags';
  if(categories && categories.length > 0){
    // console.log("improve query", 'i18n.'+lang+'.tags', {$in: categories});
    query[catKey] = {$in: categories};
  }else{
    query.$or = [
      {[catKey]: {$exists: false}},
      {[catKey]: []},
    ];
  }

  if(searchText){
    query.$text = {
      $search: searchText,
      // $language: MongoUtils.languageTextSearchCheck(optionsFromClient.lang && optionsFromClient.lang.split("-")[0]),
    };
    options.fields = {score: {$meta: "textScore"}};
    options.sort = {score: {$meta: "textScore"}};
  }else{
    options.sort = { modelUse: -1 };
  }

  const apps = Applications.find(query, _.extend(baseSearchOptions,options));
  const appsCount = Applications.find(query, _.extend({}, options, {fields: {_id: 1}})).count();
  const after = new Date();
  const userId = Meteor.userId();
  const time = after - before;

  // record history of searches for analysis on server
  Meteor.setTimeout(()=>{
    // TODO IP address ?
    UsersActions.insert({userId, lang, on: before, time, categories, searchText, resCount: apps.count(), limit: optionsFromClient.limit, skip: optionsFromClient.skip});
  },500); // make sure return of search is performed first

  // console.log("SEARCH MODELS", {appsCount, query, options, optionsFromClient});
  return {
    data: apps.fetch(),
    metadata: {count: appsCount, time},
  }
});
