import {initMetaEvents} from './meta-events.js';

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initMetaEvents);
} else {
  initMetaEvents();
}
