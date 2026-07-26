import { Locale } from '/imports/locales/';
import { Router } from '/imports/router/';
// import { Workspaces } from '/imports/database/collections/workspaces .js';
import './help.html';
import './help.css';

//console.log("LOAD help.js");

Template.helpArticles.onCreated(function () {
  this.articles = new ReactiveVar([]);
  this.isLoading = new ReactiveVar(false);
  this.autorun(()=>{
    const routeName = Router.getRouteName();
    this.isLoading.set(true);
    $.getJSON(Locale.translate('help_route_src')+'/wp-json/wp/v2/posts?filter[tag]='+routeName, (data)=>{
      this.articles.set(data.map((d)=>{
        return {
          title: d.title.rendered,
          content: d.content.rendered,
          link: d.link
        }
      }));
      this.isLoading.set(false);
    });
  });
});
