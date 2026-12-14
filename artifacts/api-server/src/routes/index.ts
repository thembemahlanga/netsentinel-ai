import { Router, type IRouter } from "express";
import healthRouter from "./health";
import dashboardRouter from "./dashboard";
import alertsRouter from "./alerts";
import decoysRouter from "./decoys";
import incidentsRouter from "./incidents";
import threatsRouter from "./threats";
import analystRouter from "./analyst";
import searchAndNotificationsRouter from "./searchAndNotifications";

const router: IRouter = Router();

router.use(healthRouter);
router.use(dashboardRouter);
router.use(alertsRouter);
router.use(decoysRouter);
router.use(incidentsRouter);
router.use(threatsRouter);
router.use(analystRouter);
router.use(searchAndNotificationsRouter);

export default router;
