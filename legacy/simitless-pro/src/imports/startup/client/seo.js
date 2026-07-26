import { Meteor } from 'meteor/meteor';
import { Router } from '/imports/router/';
import { Tracker } from 'meteor/tracker';


// import('/imports/locales/').then(({Locale})=>{ // wait for import, it's really necessary

//console.log("LOAD seo.js");

Meteor.startup(()=>{
  Meteor.setTimeout(()=>{ // delay the loading of SEO a bit as it is less important to actual users than the rest and it stutters on language loading
    // console.log("BUILD CLIENT SIDE SEO");
    const HeadTagsHandler = {
      addMeta(info) { this._addTag(info, 'meta'); },
      addLink(info) { this._addTag(info, 'link'); },
      setTitle(title) { document.title = title; },
      addLdJsonScript(jsonObj) {
        document.getElementsByTagName('head')[0].insertAdjacentHTML('beforeend', `<script type="application/ld+json" simtag="1">${JSON.stringify(jsonObj)}</script>`);
      },
      _addTag(info, tag) {
        let props = "";
        for (let key in info) {
          props += `${key}="${info[key]}" `;
        }
        const meta = `<${tag} ${props}simtag="1" />`;
        document.getElementsByTagName('head')[0].insertAdjacentHTML('beforeend', meta);
      },
      cleanTags() {
        const elements = document.querySelectorAll('[simtag="1"]');
        for (let element of elements) { // We use for-of here to loop only over iterable objects
          element.parentNode.removeChild(element);
        }
      }
    };

    Tracker.autorun(function(){
      Router.watchPathChange();
      //get route definition, add defaults, then map the object in the definition to another object with static values by running the function whenever it's one
      Meteor.setTimeout(async ()=>{ // delay seo rework, not to slow down page rendering
        HeadTagsHandler.cleanTags();
        let app = null, ws = null;
        if(Router.getParam("appUrlId")){
          const { Applications } = await import('/imports/database/collections/applications.js');
          //console.log("LOAD seo/applications");
          app = Applications.current();
        }
        if(Router.getParam("wsUrlId")){
          const { Workspaces } = await import('/imports/database/collections/workspaces.js');
          //console.log("LOAD seo/workspaces");
          ws = !app && Workspaces.current() || undefined;
        }
        const url = window.location.pathname.substring(window.location.pathname.split("/")[1].length+1);
        // console.log('gen SEO tags client', {app, ws, lang: undefined, url});
        const { genSEOTags } = await import('/imports/tools/seoBuilder.js');
        await genSEOTags(HeadTagsHandler, {app, ws, lang: undefined, url});
      }, 1000);
    });
  }, 2000);
});
// });


//TODO MORE
// https://moz.com/blog/meta-data-templates-123

// PRODUCT INFO FOR META TAGS
// <!-- Update your html tag to include the itemscope and itemtype attributes. -->
// <html itemscope itemtype="http://schema.org/Product">
//
// <!-- Place this data between the <head> tags of your website -->
// <title>Page Title. Maximum length 60-70 characters</title>
// <meta name="description" content="Page description. No longer than 155 characters." />
//
// <!-- Schema.org markup for Google+ -->
// <meta itemprop="name" content="The Name or Title Here">
// <meta itemprop="description" content="This is the page description">
// <meta itemprop="image" content="http://www.example.com/image.jpg">
//
// <!-- Twitter Card data -->
// <meta name="twitter:card" content="product">
// <meta name="twitter:site" content="@publisher_handle">
// <meta name="twitter:title" content="Page Title">
// <meta name="twitter:description" content="Page description less than 200 characters">
// <meta name="twitter:creator" content="@author_handle">
// <meta name="twitter:image" content="http://www.example.com/image.jpg">
// <meta name="twitter:data1" content="$3">
// <meta name="twitter:label1" content="Price">
// <meta name="twitter:data2" content="Black">
// <meta name="twitter:label2" content="Color">
//
// <!-- Open Graph data -->
// <meta property="og:title" content="Title Here" />
// <meta property="og:type" content="article" />
// <meta property="og:url" content="http://www.example.com/" />
// <meta property="og:image" content="http://example.com/image.jpg" />
// <meta property="og:description" content="Description Here" />
// <meta property="og:site_name" content="Site Name, i.e. Moz" />
// <meta property="og:price:amount" content="15.00" />
// <meta property="og:price:currency" content="usd" />
