import { Locale } from '/imports/locales/';


export const templates = [
  {
    title: '2 Columns',
    description: 'Insert some text over 2 columns',
    content: '<div class="row m-2"><div class="col-sm-6 p-2">Lorem Ipsum</div><div class="col-sm-6 p-2">Lorem Ipsum</div></div><p></p>'
  },
  {
    title: '3 Columns',
    description: 'Insert some text over 3 columns',
    content: '<div class="row m-2"><div class="col-md-4 p-2">Lorem Ipsum</div><div class="col-md-4 p-2">Lorem Ipsum</div><div class="col-md-4">Lorem Ipsum</div></div><p></p>'
  },
  {
    title: '4 Columns',
    description: 'Insert some text over 4 columns',
    content: '<div class="row m-2"><div class="col-md-3 p-2">Lorem Ipsum</div><div class="col-md-3 p-2">Lorem Ipsum</div><div class="col-md-3 p-2">Lorem Ipsum</div><div class="col-md-3">Lorem Ipsum</div></div><p></p>'
  },
  {
    title: 'Primary color button',
    description: 'Insert a button of the primary color defined for the app (or default from the platform)',
    content: '<div><a href="#" class="btn btn-primary m-2">Lorem Ipsum</a></div>'
  },
  {
    title: 'Primary color outline button',
    description: 'Insert an outlined button of the primary color defined for the app (or default from the platform)',
    content: '<div><a href="#" class="btn btn-primary m-2">Lorem Ipsum</a></div>'
  },
  {
    title: 'Secondary color button',
    description: 'Insert a button of the secondary color defined for the app (or default from the platform)',
    content: '<div><a href="#" class="btn btn-secondary m-2">Lorem Ipsum</a></div>'
  },
  {
    title: 'Secondary color outline button',
    description: 'Insert an outline button of the secondary color defined for the app (or default from the platform)',
    content: '<div><a href="#" class="btn btn-outline-secondary m-2">Lorem Ipsum</a></div>'
  },


  {title: 'Creation date', description: 'Inserts the text creation date and does not update it later', content: '<p class="cdate">This will be replaced with the creation date</p>'},
  {title: 'Modification date', description: 'Inserts the last modification date and updates it later', content: '<p class="mdate">This will be replaced with the creation date</p>'},

];
