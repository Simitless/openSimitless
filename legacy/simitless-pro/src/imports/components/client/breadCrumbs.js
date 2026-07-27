import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
// don't import it here. other parts of the platform will take care of importing it and will make it available to Blaze
// import { Types } from '/imports/database/collections/types .js';
// import { Workspaces } from '/imports/database/collections/workspaces .js';
// import { Applications } from '/imports/database/collections/applications .js';
// import { Landings, LandingsPublished } from '/imports/database/collections/landings .js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import Chromath from 'chromath';
import rwindow from '/imports/tools/client/rwindow.js';
import { getContrastYIQ, isDarkColor, isLightColor } from '/imports/tools/contrastColor.js';
import './breadCrumbs.html';
import './breadCrumbs.scss';

//console.log("LOAD breadCrumbs.js");

Template.pageBreadcrumbs.events({
  'click .event_goToAppEdit': function(event, template){
    stopEvent(event, template, this);
    Router.setQueryParam({edit: "app"});
    template.$('.show').removeClass('show');
  },
  'click .event_goToTypeEdit': function(event, template){
    stopEvent(event, template, this);
    const typeId = Router.getParam("typeId");
    Router.setQueryParam({edit: (typeId)?"type."+typeId:"type"});
    template.$('.show').removeClass('show');
  },
  'click .event_popupqr': async function(event, template){
    stopEvent(event, template, this);
    const { Popups } = await import('/imports/tools/client/popups/');
    await Popups.qrPopup(); // object, type
    template.$('.show').removeClass('show');
  },
});


Template.pageBreadcrumbs.helpers({
  breadCrumbBaseStyle: (color)=>{
    /* default #61477D var(--simitless);
    hover #81679d;
    light #7d5ba1;
    lighter #996FC5;
    greyed #E6E9ED; */
    const
      breadcrumbFontColor = '#434A54', // dark grey
      breadcrumbLinkColor = color,
      breadcrumbBackgroundColor = '#E6E9ED', // lighter light grey

      breadcrumbArrowFontColor = color && getContrastYIQ(color) || '#FFFFFF',
      breadcrumbArrowBackgroundColor = color,
      breadcrumbArrowBackgroundColorHover = Chromath.darken(color, 0.1).toHexString();

    /* re-transcribed from https://github.com/bootflat/bootflat.github.io/blob/master/bootflat/scss/bootflat/_breadcrumb.scss */
    /**
     * breadcrumb
     * --------------------------------------------------
     */

     // .breadcrumb {
     //   color: ${breadcrumbFontColor};
     //   background-color: ${breadcrumbBackgroundColor};
     // }
     // .breadcrumb > .active {
     //   color: ${breadcrumbFontColor};
     // }
     // .breadcrumb a {
     //   color: ${breadcrumbLinkColor};
     // }
    const ret =
      `<style>
        .breadcrumb-arrow {
          background-color: ${breadcrumbBackgroundColor};
        }
        .breadcrumb-arrow li a {
          border-color: ${breadcrumbArrowBackgroundColor};
          color: ${breadcrumbArrowFontColor};
          background-color: ${breadcrumbArrowBackgroundColor};
        }
        .breadcrumb-arrow li a:before {
          border-left-color: ${breadcrumbArrowBackgroundColor};
        }
        .breadcrumb-arrow li a:after{
          border-left-color: ${breadcrumbArrowBackgroundColor};
        }
        .breadcrumb-arrow li a:focus,
        .breadcrumb-arrow li a:after:focus {
          background-color: ${breadcrumbArrowBackgroundColorHover};
          border-color: ${breadcrumbArrowBackgroundColorHover};
        }
        .breadcrumb-arrow li a:active {
          background-color: ${Chromath.darken(breadcrumbArrowBackgroundColor, 0.1).toHexString()};
          border-color: ${Chromath.darken(breadcrumbArrowBackgroundColor, 0.1).toHexString()};
        }
        .breadcrumb-arrow li a:active:after {
          border-left-color: ${Chromath.darken(breadcrumbArrowBackgroundColor, 0.1).toHexString()};
        }
        .breadcrumb-arrow li span {
          color: ${breadcrumbFontColor};
        }
      </style>`;
    return ret;
  },
  breadCrumbLevelStyle: (color, level)=>{
    /* default #61477D;
    hover #81679d;
    light #7d5ba1;
    lighter #996FC5;
    greyed #E6E9ED; */
    const
      breadcrumbArrowBackgroundColor = color,
      lightFactor = level*0.15,
      breadcrumbArrowBackgroundColorHover = Chromath.lighten(Chromath.darken(color, 0.1).toHexString(), lightFactor).toHexString(),
      ligherLevelColor = Chromath.lighten(breadcrumbArrowBackgroundColor, lightFactor).toHexString(),
      ligherFixedColor = Chromath.lighten(Chromath.darken(breadcrumbArrowBackgroundColor, 0.1).toHexString(), lightFactor).toHexString(),

      breadcrumbArrowBackgroundColorContrast = getContrastYIQ(breadcrumbArrowBackgroundColor),
      breadcrumbArrowBackgroundColorHoverContrast = getContrastYIQ(breadcrumbArrowBackgroundColorHover),
      ligherLevelColorContrast = getContrastYIQ(ligherLevelColor),
      ligherFixedColorContrast = getContrastYIQ(ligherFixedColor)
      // breadcrumbArrowBackgroundColorComplement = Chromath.complement(breadcrumbArrowBackgroundColor).toHexString(),
      // breadcrumbArrowBackgroundColorHoverComplement = Chromath.complement(breadcrumbArrowBackgroundColorHover).toHexString(),
      // ligherLevelColorComplement = Chromath.complement(ligherLevelColor).toHexString(),
      // ligherFixedColorComplement = Chromath.complement(ligherFixedColor).toHexString(),
      // [ref0, breadcrumbArrowBackgroundColorSplitComplement, breadcrumbArrowBackgroundColorHighlight] = Chromath.splitcomplement(breadcrumbArrowBackgroundColor).map((c)=>{ return c.toHexString()}),
      // [ref1, breadcrumbArrowBackgroundColorHoverSplitComplement, breadcrumbArrowBackgroundColorHoverHighlight] = Chromath.splitcomplement(breadcrumbArrowBackgroundColorHover).map((c)=>{ return c.toHexString()}),
      // [ref2, ligherLevelColorSplitComplement, ligherLevelColorHighlight] = Chromath.splitcomplement(ligherLevelColor).map((c)=>{ return c.toHexString()}),
      // [ref3, ligherFixedColorSplitComplement, ligherFixedColorHighlight] = Chromath.splitcomplement(ligherFixedColor).map((c)=>{ return c.toHexString()})
    ;

    /* re-transcribed from https://github.com/bootflat/bootflat.github.io/blob/master/bootflat/scss/bootflat/_breadcrumb.scss */
    /**
     * breadcrumb
     * --------------------------------------------------
     */
    const ret =
      `<style>
        .breadcrumb-arrow li.light-${level} a {
          background: ${ligherLevelColor};
          background-color: ${ligherLevelColor};
          border-color: ${ligherLevelColor};
          color: ${ligherLevelColorContrast};
        }
        .breadcrumb-arrow li.light-${level} a:before {
          border-color: ${ligherLevelColor};
          border-left-color: transparent;
          color: ${ligherLevelColorContrast};
        }
        .breadcrumb-arrow li.light-${level} a:after{
          border-left-color: ${ligherLevelColor};
        }

        .breadcrumb-arrow li.light-${level} a:focus {
          background-color: ${breadcrumbArrowBackgroundColorHover};
          border-color: ${breadcrumbArrowBackgroundColorHover};
          color: ${breadcrumbArrowBackgroundColorHoverContrast};
        }
        .breadcrumb-arrow li.light-${level} a:focus:before {
          border-color: ${breadcrumbArrowBackgroundColorHover};
          border-left-color: transparent;
          color: ${breadcrumbArrowBackgroundColorHoverContrast};
        }
        .breadcrumb-arrow li.light-${level} a:focus:after{
          border-left-color: ${breadcrumbArrowBackgroundColorHover};
        }

        .breadcrumb-arrow li.light-${level} a:active {
          background-color: ${ligherFixedColor};
          border-color: ${ligherFixedColor};
          color: ${ligherFixedColorContrast};
        }
        .breadcrumb-arrow li.light-${level} a:active:before {
          border-color: ${ligherFixedColor};
          border-left-color: transparent;
          color: ${ligherFixedColorContrast};
        }
        .breadcrumb-arrow li.light-${level} a:active:after{
          border-left-color: ${ligherFixedColor};
        }


        .breadcrumb-arrow li.light-${level} span {
          color: ${breadcrumbArrowBackgroundColorContrast};
        }
      </style>`;
    return ret;
  }
});

// BACKUP of full css for breadcrums in case we ever remove the default SCSS import

// `<style>
//   .breadcrumb {
//     color: ${breadcrumbFontColor};
//     background-color: ${breadcrumbBackgroundColor};
//   }
//   .breadcrumb > .active {
//     color: ${breadcrumbFontColor};
//   }
//   .breadcrumb a {
//     color: ${breadcrumbLinkColor};
//   }
//
//   .breadcrumb-arrow {
//     padding: 0;
//     list-style: none;
//     background-color: ${breadcrumbBackgroundColor};
//     height: 36px;
//     line-height: 36px;
//   }
//
//   .breadcrumb-arrow li:first-child a {
//     border-radius: 4px 0 0 4px);
//   }
//   .breadcrumb-arrow li,
//   .breadcrumb-arrow li a,
//   .breadcrumb-arrow li span{
//     display: inline-block;
//     vertical-align: top;
//   }
//   .breadcrumb-arrow li:not(:first-child) {
//     margin-left: -5px;
//   }
//   .breadcrumb-arrow li + li:before {
//     padding: 0;
//     content: \"\";
//   }
//   .breadcrumb-arrow li span {
//     padding: 0 10px;
//   }
//   .breadcrumb-arrow li a,
//   .breadcrumb-arrow li:not(:first-child) span {
//     padding: 0 10px 0 25px;
//     height: 36px;
//     line-height: 36px;
//   }
//   .breadcrumb-arrow li:first-child a {
//     padding: 0 10px;
//   }
//   .breadcrumb-arrow li a {
//     position: relative;
//     border: 1px solid ${breadcrumbArrowBackgroundColor};
//     color: ${breadcrumbArrowFontColor};
//     background-color: ${breadcrumbArrowBackgroundColor};
//     text-decoration: none;
//   }
//   .breadcrumb-arrow li:first-child a {
//     padding-left: 10px;
//   }
//   .breadcrumb-arrow li a:before,
//   .breadcrumb-arrow li a:after {
//     position: absolute;
//     top: -1px;
//     content: '';
//     width: 0;
//     height: 0;
//     border-top: 18px solid transparent;
//     border-bottom: 18px solid transparent;
//   }
//
//   .breadcrumb-arrow li a:before {
//     right: -10px;
//     border-left-width: 11px;
//     border-left-style: solid;
//     border-left-color: ${breadcrumbArrowBackgroundColor};
//     z-index: 3;
//   }
//   .breadcrumb-arrow li a:after{
//     right: -11px;
//     border-left: 11px solid ${Chromath.darken(breadcrumbArrowBackgroundColor, 0.1).toHexString()};
//     z-index: 2;
//   }
//   .breadcrumb-arrow li a:hover,
//   .breadcrumb-arrow li a:focus {
//     background-color: ${breadcrumbArrowBackgroundColorHover};
//     border: 1px solid ${breadcrumbArrowBackgroundColorHover};
//   }
//   .breadcrumb-arrow li a:hover:before,
//   .breadcrumb-arrow li a:focus:before {
//     border-left-color: ${breadcrumbArrowBackgroundColorHover};
//   }
//   .breadcrumb-arrow li a:active {
//     background-color: ${Chromath.darken(breadcrumbArrowBackgroundColor, 0.1).toHexString()};
//     border: 1px solid ${Chromath.darken(breadcrumbArrowBackgroundColor, 0.1).toHexString()};
//   }
//   .breadcrumb-arrow li a:active:before,
//   .breadcrumb-arrow li a:active:after {
//     border-left-color: ${Chromath.darken(breadcrumbArrowBackgroundColor, 0.1).toHexString()};
//   }
//   .breadcrumb-arrow li span {
//     color: ${breadcrumbFontColor};
//   }
//
//   .breadcrumb-arrow li.light a {
//     border: 1px solid ${Chromath.lighten(breadcrumbArrowBackgroundColor, light).toHexString()};
//     color: ${Chromath.lighten(breadcrumbArrowFontColor, light).toHexString()};
//     background-color: ${Chromath.lighten(breadcrumbArrowBackgroundColor, light).toHexString()};
//   }
//   .breadcrumb-arrow li.light a:before {
//     border-left-color: ${Chromath.lighten(breadcrumbArrowBackgroundColor, light).toHexString()};
//   }
//   .breadcrumb-arrow li.light a:after{
//     border-left: 11px solid ${Chromath.lighten(Chromath.darken(breadcrumbArrowBackgroundColor, 0.1).toHexString(), light).toHexString()};
//   }
//   .breadcrumb-arrow li.light a:hover,
//   .breadcrumb-arrow li.light a:focus {
//     background-color: ${Chromath.lighten(breadcrumbArrowBackgroundColorHover, light).toHexString()};
//     border: 1px solid ${Chromath.lighten(breadcrumbArrowBackgroundColorHover, light).toHexString()};
//   }
//   .breadcrumb-arrow li.light a:hover:before,
//   .breadcrumb-arrow li.light a:focus:before {
//     border-left-color: ${Chromath.lighten(breadcrumbArrowBackgroundColorHover, light).toHexString()};
//   }
//   .breadcrumb-arrow li.light a:active {
//     background-color: ${Chromath.lighten(Chromath.darken(breadcrumbArrowBackgroundColor, 0.1).toHexString(), light).toHexString()};
//     border: 1px solid ${Chromath.lighten(Chromath.darken(breadcrumbArrowBackgroundColor, 0.1).toHexString(), light).toHexString()};
//   }
//   .breadcrumb-arrow li.light a:active:before,
//   .breadcrumb-arrow li.light a:active:after {
//     border-left-color: ${Chromath.lighten(Chromath.darken(breadcrumbArrowBackgroundColor, 0.1).toHexString(), light).toHexString()};
//   }
//   .breadcrumb-arrow li.light span {
//     color: ${Chromath.lighten(breadcrumbFontColor, light).toHexString()};
//   }
//
//   .breadcrumb-arrow li.lighter a {
//     border: 1px solid ${Chromath.lighten(breadcrumbArrowBackgroundColor, lighter).toHexString()};
//     color: ${Chromath.lighten(breadcrumbArrowFontColor, lighter).toHexString()};
//     background-color: ${Chromath.lighten(breadcrumbArrowBackgroundColor, lighter).toHexString()};
//   }
//   .breadcrumb-arrow li.lighter a:before {
//     border-left-color: ${Chromath.lighten(breadcrumbArrowBackgroundColor, lighter).toHexString()};
//   }
//   .breadcrumb-arrow li.lighter a:after{
//     border-left: 11px solid ${Chromath.lighten(Chromath.darken(breadcrumbArrowBackgroundColor, 0.1).toHexString(), lighter).toHexString()};
//     z-index: 2;
//   }
//   .breadcrumb-arrow li.lighter a:hover,
//   .breadcrumb-arrow li.lighter a:focus {
//     background-color: ${Chromath.lighten(breadcrumbArrowBackgroundColorHover, lighter).toHexString()};
//     border: 1px solid ${Chromath.lighten(breadcrumbArrowBackgroundColorHover, lighter).toHexString()};
//   }
//   .breadcrumb-arrow li.lighter a:hover:before,
//   .breadcrumb-arrow li.lighter a:focus:before {
//     border-left-color: ${Chromath.lighten(breadcrumbArrowBackgroundColorHover, lighter).toHexString()};
//   }
//   .breadcrumb-arrow li.lighter a:active {
//     background-color: ${Chromath.lighten(Chromath.darken(breadcrumbArrowBackgroundColor, 0.1).toHexString(), lighter).toHexString()};
//     border: 1px solid ${Chromath.lighten(Chromath.darken(breadcrumbArrowBackgroundColor, 0.1).toHexString(), lighter).toHexString()};
//   }
//   .breadcrumb-arrow li.lighter a:active:before,
//   .breadcrumb-arrow li.lighter a:active:after {
//     border-left-color: ${Chromath.lighten(Chromath.darken(breadcrumbArrowBackgroundColor, 0.1).toHexString(), lighter).toHexString()};
//   }
//   .breadcrumb-arrow li.lighter span {
//     color: ${Chromath.lighten(breadcrumbFontColor, lighter).toHexString()};
//   }
// </style>`;
