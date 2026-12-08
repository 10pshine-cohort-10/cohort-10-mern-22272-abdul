import express from 'express';
import noteController from '../controllers/noteController.js';
import authMiddleware from '../middleware/authMiddleware.js';

const router = express.Router();

router.get(
  "/",
  authMiddleware,
  noteController.getNotes
);


router.post(
  "/",
  authMiddleware,
  noteController.createNote
);


router.put(
  "/:id",
  authMiddleware,
  noteController.updateNote
);


router.delete(
  "/:id",
  authMiddleware,
  noteController.deleteNote
);

export default router;