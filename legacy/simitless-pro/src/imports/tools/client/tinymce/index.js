import { Meteor } from 'meteor/meteor';
import { Locale } from '/imports/locales/';
import FileTools from '/imports/tools/uploadZone/lib/fileTools.js';
import { processError, processErrorLoc } from '/imports/tools/client/processError.js';
import './tinymce.css';

// Import TinyMCE
import tinymce from 'tinymce/tinymce';
// import 'tinymce-fontawesomepicker';

// Default icons are required for TinyMCE 5.3 or above
import 'tinymce/icons/default';


// import { initRichEditor } from '/imports/tools/client/tinymce/';

export async function initRichTextEditor(options){
  return new Promise((resolve, reject) => {
    try{

      const setupFunction = options.setup || null;

      options.setup = (editor) => {
        !!setupFunction && setupFunction(editor);
        // Apply the focus effect
        editor.on("init", () => { // make it look like Simitless-styled bootstrap
          const containerStyle = editor.getContainer().style;
          containerStyle.transition = "border-color 0.15s ease-in-out, box-shadow 0.15s ease-in-out";
          containerStyle.borderRadius = "0.25rem";
        });
        editor.on("focus", () => {
         (editor.getContainer().style.boxShadow = "0 0 0 0.2rem rgb(97 71 125 / 25%)"),
         (editor.getContainer().style.borderColor = "#a188bb");
        });
        editor.on("blur", () => {
         (editor.getContainer().style.boxShadow = ""),
         (editor.getContainer().style.borderColor = "");
        });
       }
      // const useDarkMode = window.matchMedia('(prefers-color-scheme: dark)').matches;
      const settings = _.defaults(options, {
        base_url: 'https://assets.simitless.net/tinymce/',
        // content_security_policy: "default-src 'self' assets.simitless.net",
        plugins: 'print preview paste importcss searchreplace autolink directionality code visualblocks visualchars fullscreen image link media codesample table charmap hr pagebreak nonbreaking anchor toc insertdatetime advlist lists wordcount imagetools textpattern noneditable help charmap emoticons', //quickbars autosave save template fontawesomepicker
        imagetools_cors_hosts: ['picsum.photos'],
        menubar: 'edit view insert format tools table help', //file
        toolbar: 'undo redo | bold italic underline strikethrough | fontselect fontsizeselect formatselect | alignleft aligncenter alignright alignjustify | outdent indent |  numlist bullist | forecolor backcolor removeformat | pagebreak | charmap emoticons | fullscreen print | insertfile image media link anchor codesample | ltr rtl', //template save fontawesomepicker
        pagebreak_separator: '<div class="page-break" style="page-break-after: always;"></div>', //<div class="page-break" style="page-break-after: always;"><!-- pagebreak --></div>
        // pagebreak_split_block: true,
        // toolbar_sticky: true,
        // autosave_ask_before_unload: true,
        // autosave_interval: '10s',
        // autosave_prefix: '{path}{query}-{id}-',
        // autosave_restore_when_empty: false,
        // autosave_retention: '2m',
        image_advtab: true,
        a11y_advanced_options: true,
        block_unsupported_drop: true,
        paste_data_images: true,
        images_file_types: 'jpeg,jpg,jpe,jfi,jif,jfif,gif,png,webp',
        images_upload_handler: async function (blobInfo, success, failure, progress) { // no upload, just return the blobInfo.blob() as base64 data
          const maxImageSize = (_.isUndefined(options.maximumImageFileSize))? FileTools.fileSizes.inText : options.maximumImageFileSize;
          const origBase64 = blobInfo.base64();
          const {base64, resized} = await FileTools.resizeBase64ImageIfNecessary(origBase64, blobInfo.blob().type, maxImageSize);
          if(resized){
            console.log("resize", {origin: origBase64.length, newSize: base64.length, maxImageSize});
            import('/imports/tools/client/toastr.js').then(({default: toastr})=>{
              toastr.success(Locale.translate('data_fields_richtext_image_too_big', {max_image_size: FileTools.formatFileSize(maxImageSize), original_size: FileTools.formatFileSize(origBase64.length)}));
            });
          }
          // console.log("images_upload_handler", {
          //   name: blobInfo.name(),
          //   base64: blobInfo.base64(),
          //   newBase64: base64,
          //   blob: blobInfo.blob(),
          //   blobUri: blobInfo.blobUri(),
          //   filename: blobInfo.filename(),
          //   id: blobInfo.id(),
          //   name: blobInfo.name(),
          //   uri: blobInfo.uri(),
          //   blobInfo, success, failure, progress});
          success(base64);
        },
        // link_list: [
        //   { title: 'My page 1', value: 'https://www.tiny.cloud' },
        //   { title: 'My page 2', value: 'http://www.moxiecode.com' }
        // ],
        // image_list: [
        //   { title: 'My page 1', value: 'https://www.tiny.cloud' },
        //   { title: 'My page 2', value: 'http://www.moxiecode.com' }
        // ],
        // image_class_list: [
        //   { title: 'None', value: '' },
        //   { title: 'Some class', value: 'class-name' }
        // ],
        convert_urls: false,
        importcss_append: true,
        file_browser_callback_types: 'file image media',
        // file_picker_callback: function (callback, value, meta) {
        //   /* Provide file and text for the link dialog */
        //   if (meta.filetype === 'file') {
        //     callback('https://www.google.com/logos/google.jpg', { text: 'My text' });
        //   }
        //
        //   /* Provide image and alt text for the image dialog */
        //   if (meta.filetype === 'image') {
        //     callback('https://www.google.com/logos/google.jpg', { alt: 'My alt text' });
        //   }
        //
        //   /* Provide alternative source and posted for the media dialog */
        //   if (meta.filetype === 'media') {
        //     callback('movie.mp4', { source2: 'alt.ogg', poster: 'https://www.google.com/logos/google.jpg' });
        //   }
        // },
        // templates: [
        //   { title: 'New Table', description: 'creates a new table', content: '<div class="mceTmpl"><table width="98%%"  border="0" cellspacing="0" cellpadding="0"><tr><th scope="col"> </th><th scope="col"> </th></tr><tr><td> </td><td> </td></tr></table></div>' },
        //   { title: 'Starting my story', description: 'A cure for writers block', content: 'Once upon a time...' },
        //   { title: 'New list with dates', description: 'New List with dates', content: '<div class="mceTmpl"><span class="cdate">cdate</span><br /><span class="mdate">mdate</span><h2>My List</h2><ul><li></li><li></li></ul></div>' }
        // ],
        // template_cdate_format: '[Date Created (CDATE): %m/%d/%Y : %H:%M:%S]',
        // template_mdate_format: '[Date Modified (MDATE): %m/%d/%Y : %H:%M:%S]',
        height: 500,
        image_caption: true,
        // quickbars_selection_toolbar: 'bold italic | quicklink h2 h3 blockquote quickimage quicktable',
        noneditable_noneditable_class: 'mceNonEditable',
        toolbar_mode: 'sliding',
        contextmenu: 'link image imagetools table',

        // toolbar_persist: true,
        toolbar_sticky: true,

        // fontawesomeUrl: 'https://assets.simitless.net/Font-Awesome-Pro/css/all.min.css',
        // fontawesomePro: true, //default: false, enable or disable Pro vs Free font

        // skin: "bootstrap", // bootstrap is premium skin
        //skin: 'bootstrap',//useDarkMode ? 'oxide-dark' : 'oxide',
        // content_css: useDarkMode ? 'dark' : 'default',
        content_style: '.page-break { page-break-after: always; border-top: 3px dashed black; }',
        // content_style: 'body { font-family:Helvetica,Arial,sans-serif; font-size:14px }'
      });

      if(Locale.getLanguage() == 'fr') settings.language = 'fr_FR'; // default: 'en';

      if(settings.init_instance_callback){
        settings.original_init_instance_callback = settings.init_instance_callback;
      }

      settings.init_instance_callback = function(editor){
        // console.log("initialized editor", editor);

        //add compatibility code https://www.tiny.cloud/docs/integrations/bootstrap/
        $(document).on('focusin', function(e) {
          if ($(e.target).closest(".tox-tinymce, .tox-tinymce-aux, .moxman-window, .tam-assetmanager-root").length) {
            e.stopImmediatePropagation();
          }
        });
        resolve(editor);
      }

      tinymce.init(settings);
    }catch(error){
      processError(error,629 , {noToast: true});
      reject(); // don't show errors from editor to users, it may be confusing as it's not their fault -> process it quietly
    }
  });
}

  // TODO potential extensions
    // "tinymce-fontawesomepicker": "^1.0.4",
    // "tinymce-formula": "^1.1.0",
    // "tinymce-image-map": "0.0.10",
    // "tinymce-mention": "^4.0.2",
    // "tinymce-plugin-grid": "^1.0.3",
