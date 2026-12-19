import type { NextFunction, Request, Response } from "express";
import AppError from "../utilities/app-error.js";

const notFoundHandler = (req: Request, _res: Response, next: NextFunction) => {
	next(AppError.notFound(`Route not found: ${req.method} ${req.path}`));
};

export default notFoundHandler;
