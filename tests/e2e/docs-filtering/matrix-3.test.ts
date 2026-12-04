import { describe } from 'node:test';
import { matrix } from '../helpers/matrix.ts';

describe('Docs match installed roles', () => matrix(2));
