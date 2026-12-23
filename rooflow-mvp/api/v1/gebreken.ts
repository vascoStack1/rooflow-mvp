// GET /api/v1/gebreken (the list of categories, parts and defects with codes). Logic: api/_lib/baudex.ts
import { handle, type Req, type Res } from '../_lib/baudex.js'

export default function catalog(req: Req, res: Res) {
  return handle(req, res, { route: 'catalog' })
}
