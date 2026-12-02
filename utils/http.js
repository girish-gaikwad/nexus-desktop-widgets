import Soup from 'gi://Soup';
import GLib from 'gi://GLib';

const decoder = new TextDecoder('utf-8');
let _session = null;

function getSession() {
    if (!_session) {
        _session = new Soup.Session({ timeout: 12 });
    }
    return _session;
}

export function fetchJson(url, headers = {}) {
    return new Promise((resolve, reject) => {
        try {
            const session = getSession();
            const msg = Soup.Message.new('GET', url);
            msg.request_headers.append('User-Agent', 'NexusWidgets/1.0 (GNOME Shell)');
            for (const [k, v] of Object.entries(headers)) {
                msg.request_headers.append(k, v);
            }

            session.send_and_read_async(msg, GLib.PRIORITY_DEFAULT, null, (s, res) => {
                try {
                    const bytes = s.send_and_read_finish(res);
                    const status = msg.get_status();
                    if (status < 200 || status >= 300) {
                        reject(new Error(`HTTP ${status}`));
                        return;
                    }
                    const text = decoder.decode(bytes.get_data());
                    resolve(JSON.parse(text));
                } catch (e) {
                    reject(e);
                }
            });
        } catch (e) {
            reject(e);
        }
    });
}
