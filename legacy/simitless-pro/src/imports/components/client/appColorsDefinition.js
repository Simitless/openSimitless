import Chromath from 'chromath';
import { getContrastYIQ, isDarkColor, isLightColor } from '/imports/tools/contrastColor.js';


export function defineAppColors(color){
  if(!_.isEmpty(color)){
    const colors = {};
    const step = 0.15;
    const mainComplement = Chromath.complement(color);
    const [mainReference, mainSplitComplement, mainHighlight] = Chromath.splitcomplement(color).map((c)=>{ return c.toHexString()});
    let definitions = `
      --app-color: ${color};
      --app-color-contrast: ${getContrastYIQ(color)};
      --app-color-complement: ${mainComplement};
      --app-color-splitcomplement: ${mainSplitComplement};
      --app-color-highlight: ${mainHighlight};
    `;

    for (let i = 1; i*step < 1; i++) {
      const ratio = i*step;
      const lr = Chromath.lighten(color, ratio).toHexString();
      const lc = Chromath.complement(lr);
      const [lref, ls, lh] = Chromath.splitcomplement(lr).map((c)=>{ return c.toHexString()});
      const dr = Chromath.darken(color, ratio).toHexString();
      const dc = Chromath.complement(dr);
      const [dref, ds, dh] = Chromath.splitcomplement(dr).map((c)=>{ return c.toHexString()});
      definitions +=
          ` --app-color-l${i}: ${lr};`
        + ` --app-color-l${i}-contrast: ${getContrastYIQ(lr)};`
        + ` --app-color-l${i}-complement: ${lc};`
        + ` --app-color-l${i}-splitcomplement: ${ls};`
        + ` --app-color-l${i}-highlight: ${lh};`
        + ` --app-color-d${i}: ${dr};`
        + ` --app-color-d${i}-contrast: ${getContrastYIQ(dr)};`
        + ` --app-color-d${i}-complement: ${dc};`
        + ` --app-color-d${i}-splitcomplement: ${ds};`
        + ` --app-color-d${i}-highlight: ${dh};`;
    }

    // .app-container a.btn-primary, .app-container a.btn-primary:hover, .app-container a.btn-primary:focus,
    // .app-container a.btn-primary-lighter, .app-container a.btn-primary-lighter:hover, .app-container a.btn-primary-lighter:focus,
    // .app-container a.btn-primary-lightest, .app-container a.btn-primary-lightest:hover, .app-container a.btn-primary-lightest:focus,
    // .app-container a.btn-primary, .app-container a.btn-primary:hover, .app-container a.btn-primary:focus,
    // .app-container a.btn-primary, .app-container a.btn-primary:hover, .app-container a.btn-primary:focus {
    //   color: white;
    // }

    const ret =
      `<style>
        :root {
          ${definitions}
        }

        .loadingSentence {
          background-color: var(--app-color-d1-contrast) !important;
          color: var(--app-color-d1) !important;
        }
        .spinner-container .spin-container {
          border-top-color: var(--app-color-d1);
        }

        .app-container a {
          no-color: var(--app-color-d4);
        }
        .app-container a:hover, .app-container a:focus {
          color: var(--app-color-d3);
        }
        .app-container .breadcrumb a {
          color: var(--app-color-d4);
        }

        .app-container .btn-primary,
        .app-container .btn-primary.disabled,
        .app-container .btn-primary[disabled],
        .app-container .show > .dropdown-toggle.btn-primary:hover,
        .app-container .show > .btn-primary:hover,
        .app-container .show > .dropdown-toggle.btn-primary:focus,
        .app-container .show .dropdown-toggle.btn-primary,
        .app-container .show .btn-primary,
        .app-container .show > .btn-primary.dropdown-toggle {
          background-color: var(--app-color-l3);
          border-color: var(--app-color-l3);
          color: var(--app-color-l3-contrast);
        }

        .app-container .btn-link,
        .app-container .btn-link.disabled,
        .app-container .btn-link[disabled],
        .app-container .show > .dropdown-toggle.btn-link:hover,
        .app-container .show > .btn-link:hover,
        .app-container .show > .dropdown-toggle.btn-link:focus,
        .app-container .show .dropdown-toggle.btn-link,
        .app-container .show .btn-link,
        .app-container .show > .btn-link.dropdown-toggle {
          color: var(--app-color-d3);
        }

        .app-container .btn-outline-primary,
        .app-container .btn-outline-primary.disabled,
        .app-container .btn-outline-primary[disabled],
        .app-container .show > .dropdown-toggle.btn-outline-primary:hover,
        .app-container .show > .btn-outline-primary:hover,
        .app-container .show > .dropdown-toggle.btn-outline-primary:focus,
        .app-container .show .dropdown-toggle.btn-outline-primary,
        .app-container .show .btn-outline-primary,
        .app-container .show > .btn-outline-primary.dropdown-toggle {
          background-color: var(--app-color-l3-contrast);
          border-color: var(--app-color-l3);
          color: var(--app-color-l3);
        }

        .app-container .btn-primary-lighter,
        .app-container .btn-primary:active,
        .app-container .btn-primary.active,
        .app-container .btn-primary:active:hover,
        .app-container .btn-primary.active:hover,
        .app-container .btn-primary:active:focus,
        .app-container .btn-primary.active:focus,
        .app-container .show > .btn-primary:focus,
        .app-container .btn-primary:active.focus,
        .app-container .btn-primary.active.focus,
        .app-container .show > .dropdown-toggle.btn-primary.focus,
        .app-container .show > .btn-primary.focus,
        .app-container .btn-primary:hover,
        .app-container .btn-primary:focus,
        .app-container .btn-primary:not(:disabled):not(.disabled):active,
        .app-container .btn-primary:not(:disabled):not(.disabled).active,
        .app-container .dropdown-item.active,
        .app-container .dropdown-item:active {
          background-color: var(--app-color-l4);
          border-color: var(--app-color-l4);
          color: var(--app-color-l4-contrast);
        }

        .app-container .btn-primary-lightest,
        .app-container .btn-primary-lighter:active,
        .app-container .btn-primary-lighter.active,
        .app-container .btn-primary-lighter:active:hover,
        .app-container .btn-primary-lighter.active:hover,
        .app-container .btn-primary-lighter:active:focus,
        .app-container .btn-primary-lighter.active:focus,
        .app-container .show > .btn-primary-lighter:focus,
        .app-container .btn-primary-lighter:active.focus,
        .app-container .btn-primary-lighter.active.focus,
        .app-container .show > .dropdown-toggle.btn-primary-lighter.focus,
        .app-container .show > .btn-primary-lighter.focus,
        .app-container .btn-primary-lighter:hover,
        .app-container .btn-primary-lighter:focus,
        .app-container .btn-primary-lighter:not(:disabled):not(.disabled):active,
        .app-container .btn-primary-lighter:not(:disabled):not(.disabled).active {
          background-color: var(--app-color-l5);
          border-color: var(--app-color-l5);
          color: var(--app-color-l5-contrast);
        }

        .app-container .btn-primary-lightest:active,
        .app-container .btn-primary-lightest.active,
        .app-container .btn-primary-lightest:active:hover,
        .app-container .btn-primary-lightest.active:hover,
        .app-container .btn-primary-lightest:active:focus,
        .app-container .btn-primary-lightest.active:focus,
        .app-container .show > .btn-primary-lightest:focus,
        .app-container .btn-primary-lightest:active.focus,
        .app-container .btn-primary-lightest.active.focus,
        .app-container .show > .dropdown-toggle.btn-primary-lightest.focus,
        .app-container .show > .btn-primary-lightest.focus,
        .app-container .btn-primary-lightest:hover,
        .app-container .btn-primary-lightest:focus,
        .app-container .btn-primary-lightest:not(:disabled):not(.disabled):active,
        .app-container .btn-primary-lightest:not(:disabled):not(.disabled).active {
          background-color: var(--app-color-l6);
          border-color: var(--app-color-l6);
          color: var(--app-color-l6-contrast);
        }

        .fc-today.alert.alert-info, .fc-highlight {
          background-color: var(--app-color-l6) !important;
          border-color: var(--app-color-l6) !important;
          color: var(--app-color-l6-contrast) !important;
        }



        .app-container .btn-group .btn-primary, .app-container .btn-group .btn-primary:focus, .app-container .btn-group .btn-primary:active, .app-container .btn-group .btn-primary.active {
          border-left-color: var(--app-color-l1);
        }

        .app-container .btn-group-vertical .btn-primary, .app-container .btn-group-vertical .btn-primary:focus, .app-container .btn-group-vertical .btn-primary:active, .app-container .btn-group-vertical .btn-primary.active, .app-container .btn-group-vertical .btn-group .btn-primary {
          border-top-color: var(--app-color-l1) !important;
        }


        .app-container .list-group-item-primary {
          color: var(--app-color);
          background-color: var(--app-color-l3);
          border-color: var(--app-color-l2) transparent transparent transparent;
        }
        .app-container .list-group-item-primary {
          color: var(--app-color-l1);
        }
        .app-container .list-group-item-primary:hover, .app-container .list-group-item-primary:focus {
          background-color: var(--app-color-l2);
          color: var(--app-color-l2-contrast);
        }
        .app-container .list-group-item-primary.active, .app-container .list-group-item-primary:hover, .app-container .list-group-item-primary:focus {
          background-color: var(--app-color-l2);
          border-color: var(--app-color-l3) transparent transparent transparent;
          color: var(--app-color-l2-contrast);
        }


        .app-container .card-primary {
          border-color: var(--app-color-l2);
          color: var(--app-color-l2-contrast);
        }
        .app-container .card-primary > .card-header {
          background-color: var(--app-color-l2);
          border-color: var(--app-color-l2);
          color: var(--app-color-l2-contrast);
        }


        .app-container .text-primary,
        .app-container a.text-primary {
          color: var(--app-color-d3) !important;
        }
        .app-container .text-primary:hover, .app-container .text-primary:focus, .app-container .text-primary.active,
        .app-container a.text-primary:hover, .app-container a.text-primary:focus, .app-container a.text-primary.active {
          color: var(--app-color-l2) !important;
        }

        .app-container .text-primary-light,
        .app-container a.text-primary-light {
          color: var(--app-color-l3) !important;
        }
        .app-container .text-primary-light:hover, .app-container .text-primary-light:focus, .app-container .text-primary-light.active {
          color: var(--app-color-l4) !important;
        }

        .app-container .text-primary-lighter {
          color: var(--app-color-l5) !important;
        }
        .app-container .text-primary-lighter:hover, .app-container .text-primary-lighter:focus, .app-container .text-primary-lighter.active {
          color: var(--app-color-l6) !important;
        }

        .app-container .bg-primary,
        .app-container .badge-primary,
        .app-container a.badge-primary,
        .app-container li.badge-primary,
        .app-container .badge.badge-primary {
          background-color: var(--app-color-d2) !important;
          color: var(--app-color-d2-contrast) !important;
        }

        .app-container .badge-primary:hover,
        .app-container .badge-primary:focus{
          background-color: var(--app-color-d1);
          color: var(--app-color-d1-contrast);
        }

        .app-container .badge-primary:focus,
        .app-container .badge-primary.focus {
          outline: 0;
          box-shadow: 0 0 0 0.2rem var(--app-color-d2);
        }

        .app-container .bg-primary-light {
          background-color: var(--app-color-l2);
          color: var(--app-color-l2-contrast);
        }
        .app-container .bg-primary-lighter {
          background-color: var(--app-color-l4);
          color: var(--app-color-l4-contrast);
        }
        .app-container .bg-primary-lightest {
          background-color: var(--app-color-l5);
          color: var(--app-color-l5-contrast);
        }

        .app-container .toggle input[type="checkbox"]:checked + .handle.handle-primary:before,
        .app-container .toggle input[type="radio"]:checked + .handle.handle-primary:before {
          background-color: var(--app-color);
          color: var(--app-color-contrast);
        }
      </style>`;

    return ret;
  }
}
