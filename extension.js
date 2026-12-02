import { Extension } from 'resource:///org/gnome/shell/extensions/extension.js';
import { NexusApplication } from './core/application.js';

export default class NexusDesktopWidgetsExtension extends Extension {
    enable() {
        this._app = new NexusApplication(this);
        this._app.start();
    }

    disable() {
        if (this._app) {
            this._app.stop();
            this._app = null;
        }
    }
}
