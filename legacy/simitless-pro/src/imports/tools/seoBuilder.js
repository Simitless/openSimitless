


// import { genSEOTags } from '/imports/tools/seoBuilder.js';
export async function genSEOTags(TagHandler, {app, ws, lang, url}){
  const { Meteor } = await import('meteor/meteor');
  const { Router } = await import('/imports/router/');
  const { Locale } = await import('/imports/locales/');

  const defaultSEO = {
    title: 'Simitless',                 // Will apply to <title>, Twitter and OpenGraph.
    suffix: 'Simitless',
    separator: ' - ',

    // Will apply to meta, Twitter and OpenGraph.
    description: () => Locale.translate('seo_description', {}, lang),
    image: `//${Meteor.settings.public.servers.assets}/logo/2/simitless-logotext-1750_511.png`,   // Will apply to Twitter and OpenGraph.
    // icon: `//${Meteor.settings.public.servers.assets}/logo/2/simitless-logoonly-192_192.png`,
    website: () => Locale.translate('website', {}, lang),
    author: 'Simitless',
    siteName: "Simitless",
    keywords: () => Locale.translate('seo_keywords', {}, lang),

    facebookAppId: Meteor.settings.public.Facebook.appId,

    // https://dev.twitter.com/cards/types/summary
    twitterCard: 'summary', //summary_large_image
    twitterCreator:  () => Locale.translate('twitter_handle', {}, lang),
    twitterSite:  () => Locale.translate('twitter_handle', {}, lang),
  };

  const def = _.mapObject(
                _.extend(
                  {}, // copy the fields to avoid the original object to be changed
                  defaultSEO,
                  _.findWhere(
                    Router.routes,
                    {name:  Router.getRouteName()}
                  ) || {}
                ),
                function(val, key) {
                  return ((typeof val) == "function")? val() : ((val)? val: "");
                }
              );
  if(def){
    if(!def.name) def.name = Router.getRouteName(); // ensure name for unlisted routes (default login, notfourd, etc...)


    const appName = app && app.model && Locale.field(app, 'name', app, lang) || null;
    const appDescription = s.suffixIfNotNull(app && app.model && Locale.field(app, 'desc', app, lang), ' ' + Locale.translate('seo_short_desc', {}, lang)) || null;
    const appKeywords = app && appDescription && appDescription.split(/[^a-zA-Z0-9À-ÖØ-öø-ÿ]/).filter(w=>w.length>5).join(','); // split info https://stackoverflow.com/questions/20690499/concrete-javascript-regex-for-accented-characters-diacritics
    const appMakers = app && app.by && app.modby && Meteor.users.find({_id: {$in: [app.by, app.modby]}}, {fields: {'profile.name': 1}}).map(u => u && u.profile && u.profile.name);

    // console.log("app", {appName, appDescription, appKeywords, appMakers});

    const firstPartTitle = appName || ((def.name && await Router.getRouteDisplayName(def.name, defaultSEO.title)) || defaultSEO.title);
    // TODO get from workspace if whitelabel (NOTE based on route? function in each route?)
    const title = ((def.suffix && firstPartTitle != defaultSEO.title)? (firstPartTitle + def.separator + def.suffix): firstPartTitle);

    TagHandler.setTitle(title);
    TagHandler.addMeta({name: "description", content: appDescription || def.description});
    TagHandler.addMeta({name: "keywords", content: appKeywords && (appKeywords + ',' + def.keywords) || def.keywords});
    TagHandler.addMeta({name: "author", content: appMakers && appMakers + ', Simitless' || 'Simitless'});


    // set favicon
    // try for app icon first
    if(app && app.icon && app.icon.tn && app.icon.tn[0] && app.icon.tn[0].url){
      TagHandler.addLink({rel: "icon", type: "image/png", href: app.icon.tn[0].url});
      TagHandler.addMeta({property: 'og:image', content:  app.icon.tn[0].url});
      TagHandler.addMeta({property: 'twitter:image', content: app.icon.tn[0].url});
    }else{
      // try for the workspace icon
      if(ws && ws.icon && ws.icon.tn && ws.icon.tn[0] && ws.icon.tn[0].url){
        TagHandler.addLink({rel: "icon", type: "image/png", href: ws.icon.tn[0].url});
        TagHandler.addMeta({property: 'og:image', content: ws.icon.tn[0].url});
        TagHandler.addMeta({property: 'twitter:image', content:  ws.icon.tn[0].url});
      }else{
        // use the default Simitless icon
        TagHandler.addLink({rel: "icon", type: "image/png", href: def.image});
        TagHandler.addMeta({property: 'og:image', content: def.image});
        TagHandler.addMeta({property: 'twitter:image', content: def.image});
      }
    }

    // add hreflang
    if(url){
      for(let innerLang of Locale.availableLanguages){
        TagHandler.addLink({rel: 'alternate', hreflang: innerLang, href: Meteor.absoluteUrl(innerLang+url)});
        TagHandler.addMeta({propery: 'og:locale:alternate', content: innerLang});
      }
    }
    // add canonical - https://www.semrush.com/blog/7-common-hreflang-mistakes-and-how-to-fix-them/
    TagHandler.addLink({rel: 'canonical', href: 'https://simitless.com/'+lang+url});

    // TODO add schema.org
    // TagHandler.addLdJsonScript({ '@context': 'http://schema.org', '@type': 'Organization', url: def.website, logo: def.image });

    // TagHandler.addMeta({property: 'og:image', content: def.image});
    // TagHandler.addMeta({property: 'og:image:width', content: '2083'});
    // TagHandler.addMeta({property: 'og:image:height', content: '1091'});
    TagHandler.addMeta({property: 'og:site_name', content: def.siteName});
    TagHandler.addMeta({property: 'og:title', content: title});
    TagHandler.addMeta({property: 'og:type', content: 'website'});
    TagHandler.addMeta({property: 'og:url', content: 'https://simitless.com/'+lang+url});
    TagHandler.addMeta({property: 'og:description', content: appDescription || def.description});
    TagHandler.addMeta({property: 'og:locale', content: lang});
    TagHandler.addMeta({property: 'fb:app_id', content: def.facebookAppId});

    TagHandler.addMeta({property: 'description', content: appDescription || def.description});
    TagHandler.addMeta({property: 'twitter:card', content: def.twitterCard});
    TagHandler.addMeta({property: 'twitter:site', content: def.twitterSite});
    TagHandler.addMeta({property: 'twitter.creator', content: def.twitterCreator});
    TagHandler.addMeta({property: 'twitter:title', content: title});
    TagHandler.addMeta({property: 'twitter:description', content: appDescription || def.description});

    // TagHandler.addLink({rel: 'alternate', title: Locale.translate('seo_blog_title', {}, lang), type: "application/rss+xml", href: Locale.translate('seo_blog_feed_url') });
    TagHandler.addLink({rel: 'author', title: Locale.translate('seo_author_title', {}, lang), href: Locale.translate('seo_author_url', {}, lang) });

    const howto = app && app.model && Locale.field(app, 'howto', app, lang);
    if(app && howto){
      TagHandler.addLink({rel: 'help', title: Locale.translate('seo_help_title', {}, lang), href: howto });
    }else{
      TagHandler.addLink({rel: 'help', title: Locale.translate('seo_help_title', {}, lang), href: Locale.translate('website_help', {}, lang) });
    }
  }
}
