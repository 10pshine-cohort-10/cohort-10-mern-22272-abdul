import express from 'express';
import noteController from '../controllers/noteController.js';
import authMiddleware from '../middleware/authMiddleware.js';

const router = express.Router();

router.get(
  "/",
  authMiddleware,
  noteController.getNotes
);

router.get(
  "/trash",
  authMiddleware,
  noteController.getTrashNotes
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

router.patch(
  "/:id/pin",
  authMiddleware,
  noteController.togglePin
);

router.patch(
  "/:id/trash",
  authMiddleware,
  noteController.deleteNote
);

router.patch(
  "/:id/restore",
  authMiddleware,
  noteController.restoreNote
);

router.delete(
  "/:id/permanent",
  authMiddleware,
  noteController.permanentDeleteNote
);

router.delete(
  "/:id",
  authMiddleware,
  noteController.deleteNote
);

export default router;
