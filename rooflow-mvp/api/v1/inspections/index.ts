// GET /api/v1/inspections (list). Logic: api/_lib/baudex.ts
import { handle, type Req, type Res } from '../../_lib/baudex.js'

export default function list(req: Req, res: Res) {
  return handle(req, res, { route: 'list' })
}
