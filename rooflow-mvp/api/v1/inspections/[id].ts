// GET /api/v1/inspections/{id} (detail). Logic: api/_lib/baudex.ts
import { handle, type Req, type Res } from '../../_lib/baudex.js'

export default function detail(req: Req, res: Res) {
  return handle(req, res, { route: 'detail' })
}
