import { Meteor } from 'meteor/meteor';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemFields } from '/imports/tools/systemfields.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import { Types } from '/imports/database/collections/types.js';
import { Products } from '/imports/database/collections/products.js';
import { LandingsPublished } from '/imports/database/collections/landings.js';
import { Applications } from '/imports/database/collections/applications.js';
import { Locale } from '/imports/locales/';

import '/imports/tools/deployDate/server/deployDate.js';
// sitemaps.config('gzip', true);

sitemaps.add('/sitemap.xml', function () {
  const lastRedeploy = Meteor.call("lastDeployedDate");
  console.log("======= generating sitemap", lastRedeploy, "=======");
  let mostRecentAllAppsDate = lastRedeploy;

  const allUrls = [];

  // each open apps
  Applications.find({open: true}).forEach(function(app){
    let mostRecentAppDate = lastRedeploy;
    if(app.mod > mostRecentAppDate) mostRecentAppDate = app.mod;
    if(app.mod > mostRecentAllAppsDate) mostRecentAppDate = app.mod;

    // each type in open apps
    // const objectAsTypesList = SystemFields.objectFields().map(t=>t.code);
    // SimLog.findIn(objectAsTypesList);
    // Types.find({appId: app._id, override: {$ne: true}, sub: {$exists: true}, "sub.0": {$exists: true}, as: {$in: objectAsTypesList}}).forEach(function(type){
    //   if(type.mod > mostRecentAppDate) mostRecentAppDate = type.mod;
    //   let mostRecentTypeDate = mostRecentAppDate;
    //   if(type.mod > mostRecentTypeDate) mostRecentTypeDate = type.mod;
    //
    //   // each data form in open apps
    //   DataManager.getCollection(type._id).find({typeId: type._id, override: {$ne: true}}).forEach(function(data){
    //     if(data.mod > mostRecentTypeDate) mostRecentTypeDate = data.mod;
    //     allUrls.push({
    //       page: '/'+(app.lang || Locale.defaultLanguage)+'/a/'+app.urlid+'/type/'+type._id+'/data/'+data._id,
    //       lastmod: data.mod,         // or new Date().getTime()
    //       // changefreq: 'weekly', //TODO determine that from history of the type
    //       priority: 0.4,
    //       // xHtmlLinks: [], //TODO add alternative language for apps when multilingual supported
    //     });
    //   });
    //
    //   allUrls.push({
    //     page: '/'+(app.lang || Locale.defaultLanguage)+'/a/'+app.urlid+'/type/'+type._id,
    //     lastmod: mostRecentTypeDate,         // or new Date().getTime()
    //     // changefreq: 'weekly', //TODO determine that from history of the type
    //     priority: 0.6,
    //     // xHtmlLinks: [], //TODO add alternative language for apps when multilingual supported
    //   });
    //
    //   // each open app type data licence
    //   allUrls.push({
    //     page: '/'+(app.lang || Locale.defaultLanguage)+'/a/'+app.urlid+'/type/'+type._id+'/license',
    //     lastmod: type.mod,         // or new Date().getTime()
    //     // changefreq: 'weekly', //TODO determine that from history of the type
    //     priority: 0.1,
    //     // xHtmlLinks: [], //TODO add alternative language for apps when multilingual supported
    //   });
    // });

    // add the app record itself now that we have the latest date
    allUrls.push({
      page: '/'+(app.lang || Locale.defaultLanguage)+'/a/'+app.urlid,
      lastmod: mostRecentAppDate,         // or new Date().getTime()
      // changefreq: 'weekly', //TODO determine that from history of the type
      priority: 0.8,
      // xHtmlLinks: [], //TODO add alternative language for apps when multilingual supported
    });

    // each open app data licence
    // allUrls.push({
    //   page: '/'+(app.lang || Locale.defaultLanguage)+'/a/'+app.urlid+'/license',
    //   lastmod: app.mod,         // or new Date().getTime()
    //   // changefreq: 'weekly', //TODO determine that from history of the type
    //   priority: 0.2,
    //   // xHtmlLinks: [], //TODO add alternative language for apps when multilingual supported
    // });

    const prods = Products.find({avail: true});
    if(prods.count() > 0){
      let mostRecentProdDate = app.mod;
      // each list of products for apps with active products
      prods.forEach(function(prod){
        if(prod.mod > mostRecentProdDate) mostRecentProdDate = prod.mod;
        allUrls.push({
          page: '/'+(app.lang || Locale.defaultLanguage)+'/a/'+app.urlid+'/product/'+prod._id,
          lastmod: prod.mod,         // or new Date().getTime()
          // changefreq: 'weekly', //TODO determine that from history of the type
          priority: 0.3,
          // xHtmlLinks: [], //TODO add alternative language for apps when multilingual supported
        });
      });

      // each active product page
      allUrls.push({
        page: '/'+(app.lang || Locale.defaultLanguage)+'/a/'+app.urlid+'/product/',
        lastmod: mostRecentProdDate,         // or new Date().getTime()
        // changefreq: 'weekly', //TODO determine that from history of the type
        priority: 0.5,
        // xHtmlLinks: [], //TODO add alternative language for apps when multilingual supported
      });
    }
  });

  // each landing page
  LandingsPublished.find().forEach(function(landing){
    allUrls.push({
      page: '/'+(landing.lang || Locale.defaultLanguage)+'/l/'+landing.urlid,
      lastmod: landing.mod,         // or new Date().getTime()
      // changefreq: 'weekly', //TODO determine that from history of the type
      priority: 0.7,
      // xHtmlLinks: [], //TODO add alternative language for apps when multilingual supported
    });
  });

  // marketplaces

  for(let lang of Locale.availableLanguages){
    const marketplaceRoute = {
      page: '/'+lang+'/market',
      lastmod: mostRecentAllAppsDate,         // or new Date().getTime()
      // changefreq: 'hourly',
      priority: 1,
      xHtmlLinks: [],
      images: [
        {
          loc: `//${Meteor.settings.public.servers.assets}/img/marketplaceBanner.jpg`,
          caption: Locale.translate("market_best_info",{},lang), title: Locale.translate("market_find_answers",{},lang),
          license: "https://legal.simitless.com/#privacycopyright",
        }
      ],
    };

    for(let innerLang of Locale.availableLanguages){
      marketplaceRoute.xHtmlLinks.push({ ref: 'alternate', 'hreflang': innerLang, 'href': '/'+innerLang+'/market' });
    }

    allUrls.push(marketplaceRoute);
  }

  // marketplace with common tags/filtering (later, when search is implemented)
  // home, workspaces list, app lists (identical pages) (?)
  const staticPages  = [
    {url:'/', image: `https://${Meteor.settings.public.servers.assets}/img/icons/workspaceBackground.png`},
    {url:'/w', image: `https://${Meteor.settings.public.servers.assets}/img/icons/workspaceBackground.png`},
    {url:'/a', image: `https://${Meteor.settings.public.servers.assets}/img/icons/appsBackground.png`},
    {url:'/user'}
  ];

  for(let page of staticPages){
    for(let lang of Locale.availableLanguages){
      const homeRoute = {
        page: '/'+lang+page.url,
        lastmod: lastRedeploy,         // or new Date().getTime()
        // changefreq: 'hourly',
        priority: 0,
        xHtmlLinks: [],
      };

      for(let innerLang of Locale.availableLanguages){
        homeRoute.xHtmlLinks.push({ ref: 'alternate', 'hreflang': innerLang, 'href': '/'+innerLang+'/market' });
      }

      if(page.image){
        homeRoute.images= [{ loc: page.image}];
      };

      allUrls.push(homeRoute);
    }
  }

  console.log("======= Done with generating Sitemap", allUrls.length, "=======");
  return allUrls;
});

// [
//   {
//     // Required.  http[s]://sitename.com automatically prepended */
//     page: '/pageName',
//     // Optional.  Timestamp of when the page was last modified.
//     lastmod: new Date(),         // or new Date().getTime()
//     // Optional.  always, hourly, daily, weekly, monthly, yearly, never
//     // http://www.sitemaps.org/protocol.html#changefreqdef
//     changefreq: 'monthly',
//     // Optional.  http://www.sitemaps.org/protocol.html#prioritydef
//     priority: 0.8
//     // Optional.  https://support.google.com/webmasters/answer/2620865
//     // Again, the base URL is automatically prepended to the href key
//     xHtmlLinks: [
//       { ref: 'alternate', 'hreflang': 'en', 'href': 'en/blah' },
//       { ref: 'alternate', 'hreflang': 'de', 'href': 'de/blah' }
//     ],
//     // Optional.  https://support.google.com/webmasters/answer/2620865?hl=en
//     // Again, the base URL is automatically prepended to the loc key
//     images: [
//       { loc: '/myImg.jpg' },      // Only loc is required
//       { loc: '/myOtherImg.jpg',   // Below properties are optional
//         caption: "..", geo_location: "..", title: "..", license: ".."}
//     ],
//     // Optional.  https://support.google.com/webmasters/answer/80472?hl=en
//     // Again, the base URL is automatically prepended to loc, *_loc
//     videos: [
//       { loc: '/myVideo.jpg' },    // Only loc is required
//       { loc: '/myOtherVideo.jpg'  // Below properties are optional
//         thumbnail_loc: "..", title: "..", description: "..", etc: ".." }
//     ]
//   }
// ]
