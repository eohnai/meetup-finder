import './styles.css';
import { createMap } from './map';
import { setUpFinder } from './finder';
import { setUpShare } from './share-ui';

const el = document.getElementById('map');
if (!el) throw new Error('#map element missing');
setUpShare(setUpFinder(createMap(el)));
