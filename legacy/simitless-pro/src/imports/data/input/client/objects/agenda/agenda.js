import { Meteor } from 'meteor/meteor';
import { Template } from 'meteor/templating';
import { Router } from '/imports/router/';
import { Locale } from '/imports/locales/';
import { SimLog } from '/imports/tools/simlog.js';
import { SystemRoles } from '/imports/security/systemRoles.js';
import { ReactiveVar } from '/imports/tools/extendedReactiveVars.js';
import { Types } from '/imports/database/collections/types.js';
import { FilterTools } from '/imports/data/input/filterTools.js';
import { DataManager } from '/imports/tools/dataManager/dataManager.js';
import '/imports/data/input/client/actions/bulkSelectControls.js';
import { Random } from 'meteor/random';
import { goToEditRecord } from '/imports/tools/client/dataEditNavigate.js';
import getColor from '/imports/tools/client/getColor.js';

import '/imports/tools/client/templateImport/';
import {importCalendarLocale, calendarOnCreated, calendarHelpers, calendarEvents, calendarOnRendered, calendarOnDestroyed} from '../calendar/calendar.js';
import listPlugin from '@fullcalendar/list';
import './agenda.html';

//console.log("LOAD agenda.js");

Template.agenda.onCreated(calendarOnCreated);
Template.agenda.helpers(calendarHelpers);

Template.agenda.events(calendarEvents);


Template.agenda.onRendered(function(){
    calendarOnRendered.call(this, {
      prefix: 'agenda_',
      plugins: [listPlugin],
      defaultView: 'listWeek',
      header: {
        left: 'title',
        center: 'prevYear,prev,today,next,nextYear',
        right: 'listYear,listMonth,listWeek,listDay',
      },
      // themeSystem: 'standard',
      defaultColor: undefined,
      fontColor: undefined,
      views: {
        listYear: {
          buttonText: Locale.translate('recurrence_year'),
        },
        listMonth: {
          buttonText: Locale.translate('recurrence_month'),
        },
        listWeek: {
          buttonText: Locale.translate('recurrence_week'),
        },
        listDay: {
          buttonText: Locale.translate('recurrence_day'),
        },
      }
    });
});

Template.agenda.onDestroyed(calendarOnDestroyed);
