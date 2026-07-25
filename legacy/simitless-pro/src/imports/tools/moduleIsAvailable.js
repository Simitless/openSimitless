
//import { moduleIsAvailable } from '/imports/tools/moduleIsAvailable.js';

export default function moduleIsAvailable (path) {
    try {
        require.resolve(path);
        return true;
    } catch (e) {
        return false;
    }
}
