
import SearchSource from '/imports/tools/searchsource/server/';
import { Types } from '/imports/database/collections/types.js';

SearchSource.defineSource('typeModels', function(searchText, optionsFromClient) {
  const before = new Date();
  const query = { model: true };
  const options = {};
  const baseSearchOptions = {
    limit: (optionsFromClient.limit && optionsFromClient.limit < 1000 && optionsFromClient.limit > 0)? optionsFromClient.limit: 5,
    skip: (optionsFromClient.skip && optionsFromClient.skip > 0)? optionsFromClient.skip: 0,
  };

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

  if(optionsFromClient.mainOnly){
    query["prts"] = {$exists: false};
  }else{
    query["prts.0"] = {$exists: true};
  }

  const types = Types.find(query, _.extend(baseSearchOptions,options));
  const typesCount = Types.find(query, _.extend({}, options, {fields: {_id: 1}})); // count only the _id, minimize db data handling maybe...
  const after = new Date();
  return {
    data: types.fetch(),
    metadata: {count: typesCount.count(), time: (after-before)},
  }
});
