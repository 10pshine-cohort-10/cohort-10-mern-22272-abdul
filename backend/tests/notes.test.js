import chai from 'chai';
import chaiHttp from 'chai-http';
import app from '../server.js';
import User from '../models/User.js';
import Note from '../models/Note.js';

chai.use(chaiHttp);
const { expect } = chai;

describe('Notes API Tests', () => {
  const emails = ['notes_test@example.com', 'notes_other@example.com'];
  let token = '';
  let otherToken = '';
  let noteId = '';
  let organizedNoteId = '';
  let newerNoteId = '';

  before(async () => {
    const existingUsers = await User.find({ email: { $in: emails } });
    await Note.deleteMany({ user: { $in: existingUsers.map((u) => u._id) } });
    await User.deleteMany({ email: { $in: emails } });

    await chai
      .request(app)
      .post('/api/auth/signup')
      .send({ name: 'Notes Tester', email: emails[0], phone: '03111234567', password: 'password123' });

    await chai
      .request(app)
      .post('/api/auth/signup')
      .send({ name: 'Other Tester', email: emails[1], phone: '03111234568', password: 'password123' });

    const res = await chai
      .request(app)
      .post('/api/auth/login')
      .send({ email: emails[0], password: 'password123' });
    token = res.body.token;

    const otherRes = await chai
      .request(app)
      .post('/api/auth/login')
      .send({ email: emails[1], password: 'password123' });
    otherToken = otherRes.body.token;
  });

  after(async () => {
    const users = await User.find({ email: { $in: emails } });
    await Note.deleteMany({ user: { $in: users.map((u) => u._id) } });
    await User.deleteMany({ email: { $in: emails } });
  });

  it('should reject notes access without token', async () => {
    const res = await chai.request(app).get('/api/notes');
    expect(res).to.have.status(401);
  });

  it('should reject notes access with invalid token', async () => {
    const res = await chai
      .request(app)
      .get('/api/notes')
      .set('Authorization', 'Bearer invalidtoken');
    expect(res).to.have.status(401);
  });

  it('should create a new note', async () => {
    const res = await chai
      .request(app)
      .post('/api/notes')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Test Note for API', content: 'This is a test content' });
    expect(res).to.have.status(201);
    expect(res.body).to.have.property('title').eql('Test Note for API');
    expect(res.body).to.have.property('isPinned').eql(false);
    expect(res.body).to.have.property('colorLabel').eql('none');
    expect(res.body).to.have.property('tags').eql([]);
    noteId = res.body._id;
  });

  it('should reject creating a note with empty content', async () => {
    const res = await chai
      .request(app)
      .post('/api/notes')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Empty Content Note', content: '<p><br></p>' });
    expect(res).to.have.status(400);
    expect(res.body).to.have.property('message').eql('Content is required');
  });

  it('should reject creating a note with empty HTML entity content', async () => {
    const res = await chai
      .request(app)
      .post('/api/notes')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Entity Note', content: '<p>&nbsp;</p>' });
    expect(res).to.have.status(400);
    expect(res.body).to.have.property('message').eql('Content is required');
  });

  it('should reject creating a note with non-string title', async () => {
    const res = await chai
      .request(app)
      .post('/api/notes')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 123, content: 'Valid content' });
    expect(res).to.have.status(400);
    expect(res.body).to.have.property('message').eql('Title is required');
  });

  it('should create a note with normalized tags and a color label', async () => {
    const res = await chai
      .request(app)
      .post('/api/notes')
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Organized Note',
        content: 'Tagged content',
        tags: [' Work ', 'work', 'Ideas', '  '],
        colorLabel: 'rose',
      });
    expect(res).to.have.status(201);
    expect(res.body).to.have.property('tags').eql(['Work', 'Ideas']);
    expect(res.body).to.have.property('colorLabel').eql('rose');
    organizedNoteId = res.body._id;
  });

  it('should reject an invalid color label', async () => {
    const res = await chai
      .request(app)
      .post('/api/notes')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Bad Color', content: 'Content', colorLabel: 'blue' });
    expect(res).to.have.status(400);
    expect(res.body).to.have.property('message').eql('Invalid color label');
  });

  it('should reject invalid tags payload', async () => {
    const res = await chai
      .request(app)
      .post('/api/notes')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Bad Tags', content: 'Content', tags: 'work' });
    expect(res).to.have.status(400);
    expect(res.body).to.have.property('message').eql('Tags must be an array of strings');
  });

  it('should reject too many tags', async () => {
    const tags = Array.from({ length: 11 }, (_, index) => `tag${index}`);
    const res = await chai
      .request(app)
      .post('/api/notes')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Too Many Tags', content: 'Content', tags });
    expect(res).to.have.status(400);
    expect(res.body).to.have.property('message').eql('A note can have at most 10 tags');
  });

  it('should get active notes for the logged-in user', async () => {
    const res = await chai
      .request(app)
      .get('/api/notes')
      .set('Authorization', `Bearer ${token}`);
    expect(res).to.have.status(200);
    expect(res.body).to.be.an('array');
    expect(res.body.length).to.be.greaterThan(0);
  });

  it('should reject pinning with a non-boolean value', async () => {
    const res = await chai
      .request(app)
      .patch(`/api/notes/${organizedNoteId}/pin`)
      .set('Authorization', `Bearer ${token}`)
      .send({ isPinned: 'yes' });
    expect(res).to.have.status(400);
    expect(res.body).to.have.property('message').eql('isPinned must be a boolean');
  });

  it('should pin a note', async () => {
    const res = await chai
      .request(app)
      .patch(`/api/notes/${organizedNoteId}/pin`)
      .set('Authorization', `Bearer ${token}`)
      .send({ isPinned: true });
    expect(res).to.have.status(200);
    expect(res.body).to.have.property('isPinned').eql(true);
  });

  it('should list pinned notes first', async () => {
    const createRes = await chai
      .request(app)
      .post('/api/notes')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Newer Note', content: 'A newer unpinned note' });
    expect(createRes).to.have.status(201);
    newerNoteId = createRes.body._id;

    const res = await chai
      .request(app)
      .get('/api/notes')
      .set('Authorization', `Bearer ${token}`);
    expect(res).to.have.status(200);
    expect(res.body[0]).to.have.property('_id').eql(organizedNoteId);
    expect(res.body[0]).to.have.property('isPinned').eql(true);
  });

  it('should reject updating a note with empty content', async () => {
    const res = await chai
      .request(app)
      .put(`/api/notes/${noteId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Updated Test Note', content: '   ' });
    expect(res).to.have.status(400);
    expect(res.body).to.have.property('message').eql('Content is required');
  });

  it('should update a note', async () => {
    const res = await chai
      .request(app)
      .put(`/api/notes/${noteId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Updated Test Note', content: 'Updated content' });
    expect(res).to.have.status(200);
    expect(res.body).to.have.property('title').eql('Updated Test Note');
  });

  it('should update note tags and color label', async () => {
    const res = await chai
      .request(app)
      .put(`/api/notes/${organizedNoteId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({
        title: 'Organized Note',
        content: 'Tagged content',
        tags: ['Urgent', 'Plan'],
        colorLabel: 'sky',
      });
    expect(res).to.have.status(200);
    expect(res.body).to.have.property('tags').eql(['Urgent', 'Plan']);
    expect(res.body).to.have.property('colorLabel').eql('sky');
    expect(res.body).to.have.property('isPinned').eql(true);
  });

  it('should reject updating a note with invalid tags', async () => {
    const res = await chai
      .request(app)
      .put(`/api/notes/${organizedNoteId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Organized Note', content: 'Tagged content', tags: [123] });
    expect(res).to.have.status(400);
    expect(res.body).to.have.property('message').eql('Tags must be an array of strings');
  });

  it('should not allow another user to modify notes', async () => {
    const pinRes = await chai
      .request(app)
      .patch(`/api/notes/${organizedNoteId}/pin`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ isPinned: false });
    expect(pinRes).to.have.status(403);

    const trashRes = await chai
      .request(app)
      .delete(`/api/notes/${organizedNoteId}`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(trashRes).to.have.status(403);
  });

  it('should move a note to trash instead of deleting it permanently', async () => {
    const res = await chai
      .request(app)
      .delete(`/api/notes/${organizedNoteId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(res).to.have.status(200);
    expect(res.body).to.have.property('message').eql('Note moved to trash');
    expect(res.body.note).to.have.property('deletedAt').that.is.a('string');
    expect(res.body.note).to.have.property('stateVersion').that.is.a('number');

    const activeRes = await chai
      .request(app)
      .get('/api/notes')
      .set('Authorization', `Bearer ${token}`);
    expect(activeRes.body.map((n) => n._id)).to.not.include(organizedNoteId);

    const trashRes = await chai
      .request(app)
      .get('/api/notes/trash')
      .set('Authorization', `Bearer ${token}`);
    expect(trashRes).to.have.status(200);
    expect(trashRes.body.map((n) => n._id)).to.include(organizedNoteId);
  });

  it('should block editing or pinning a trashed note', async () => {
    const updateRes = await chai
      .request(app)
      .put(`/api/notes/${organizedNoteId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Organized Note', content: 'Changed content' });
    expect(updateRes).to.have.status(400);

    const pinRes = await chai
      .request(app)
      .patch(`/api/notes/${organizedNoteId}/pin`)
      .set('Authorization', `Bearer ${token}`)
      .send({ isPinned: false });
    expect(pinRes).to.have.status(400);
  });

  it('should not allow another user to restore or permanently delete trashed notes', async () => {
    const restoreRes = await chai
      .request(app)
      .patch(`/api/notes/${organizedNoteId}/restore`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(restoreRes).to.have.status(403);

    const deleteRes = await chai
      .request(app)
      .delete(`/api/notes/${organizedNoteId}/permanent`)
      .set('Authorization', `Bearer ${otherToken}`);
    expect(deleteRes).to.have.status(403);
  });

  it('should restore a trashed note', async () => {
    const trashBefore = await chai
      .request(app)
      .get('/api/notes/trash')
      .set('Authorization', `Bearer ${token}`);
    const trashedNote = trashBefore.body.find((n) => n._id === organizedNoteId);
    expect(trashedNote).to.exist;

    const res = await chai
      .request(app)
      .patch(`/api/notes/${organizedNoteId}/restore`)
      .set('Authorization', `Bearer ${token}`)
      .send({ deletedAt: trashedNote.deletedAt });
    expect(res).to.have.status(200);
    expect(res.body).to.have.property('deletedAt').eql(null);

    const activeRes = await chai
      .request(app)
      .get('/api/notes')
      .set('Authorization', `Bearer ${token}`);
    expect(activeRes.body.map((n) => n._id)).to.include(organizedNoteId);

    const trashRes = await chai
      .request(app)
      .get('/api/notes/trash')
      .set('Authorization', `Bearer ${token}`);
    expect(trashRes.body.map((n) => n._id)).to.not.include(organizedNoteId);
  });

  it('should reject permanently deleting a note that is not in trash', async () => {
    const res = await chai
      .request(app)
      .delete(`/api/notes/${organizedNoteId}/permanent`)
      .set('Authorization', `Bearer ${token}`);
    expect(res).to.have.status(400);
    expect(res.body).to.have.property('message').eql('Note must be in trash before permanent deletion');
  });

  it('should permanently delete a trashed note', async () => {
    const trashRes = await chai
      .request(app)
      .delete(`/api/notes/${organizedNoteId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(trashRes).to.have.status(200);

    const invalidTypeRes = await chai
      .request(app)
      .delete(`/api/notes/${organizedNoteId}/permanent`)
      .set('Authorization', `Bearer ${token}`)
      .send({ deletedAt: { toString: null } });
    expect(invalidTypeRes).to.have.status(400);
    expect(invalidTypeRes.body).to.have.property('message').eql('Invalid trash timestamp');

    const unconfirmedRes = await chai
      .request(app)
      .delete(`/api/notes/${organizedNoteId}/permanent`)
      .set('Authorization', `Bearer ${token}`);
    expect(unconfirmedRes).to.have.status(400);
    expect(unconfirmedRes.body).to.have.property('message').eql('Trash timestamp is required');

    const res = await chai
      .request(app)
      .delete(`/api/notes/${organizedNoteId}/permanent`)
      .set('Authorization', `Bearer ${token}`)
      .send({ deletedAt: trashRes.body.note.deletedAt });
    expect(res).to.have.status(200);
    expect(res.body).to.have.property('message').eql('Note permanently deleted');

    const trashList = await chai
      .request(app)
      .get('/api/notes/trash')
      .set('Authorization', `Bearer ${token}`);
    expect(trashList.body.map((n) => n._id)).to.not.include(organizedNoteId);

    const activeList = await chai
      .request(app)
      .get('/api/notes')
      .set('Authorization', `Bearer ${token}`);
    expect(activeList.body.map((n) => n._id)).to.not.include(organizedNoteId);
  });

  it('should not allow another user to pin an active note', async () => {
    const res = await chai
      .request(app)
      .patch(`/api/notes/${newerNoteId}/pin`)
      .set('Authorization', `Bearer ${otherToken}`)
      .send({ isPinned: true });
    expect(res).to.have.status(403);
  });

  it('should move a note to trash when deleting', async () => {
    const res = await chai
      .request(app)
      .delete(`/api/notes/${noteId}`)
      .set('Authorization', `Bearer ${token}`);
    expect(res).to.have.status(200);
    expect(res.body).to.have.property('message').eql('Note moved to trash');
  });

  it('should move a note to trash via PATCH and reject a duplicate move', async () => {
    const createRes = await chai
      .request(app)
      .post('/api/notes')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Patch Trash', content: 'Patch trash content' });
    expect(createRes).to.have.status(201);

    const res = await chai
      .request(app)
      .patch(`/api/notes/${createRes.body._id}/trash`)
      .set('Authorization', `Bearer ${token}`);
    expect(res).to.have.status(200);
    expect(res.body).to.have.property('message').eql('Note moved to trash');
    expect(res.body.note).to.have.property('deletedAt').that.is.a('string');
    expect(res.body.note).to.have.property('stateVersion').that.is.a('number');

    const duplicateRes = await chai
      .request(app)
      .patch(`/api/notes/${createRes.body._id}/trash`)
      .set('Authorization', `Bearer ${token}`);
    expect(duplicateRes).to.have.status(400);
    expect(duplicateRes.body).to.have.property('message').eql('Note is already in trash');
  });

  it('should bind permanent deletion to the confirmed trash entry', async () => {
    const createRes = await chai
      .request(app)
      .post('/api/notes')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Stale Trash Entry', content: 'Stale trash content' });
    expect(createRes).to.have.status(201);
    const targetId = createRes.body._id;

    const firstTrash = await chai
      .request(app)
      .patch(`/api/notes/${targetId}/trash`)
      .set('Authorization', `Bearer ${token}`);
    expect(firstTrash).to.have.status(200);
    const firstDeletedAt = firstTrash.body.note.deletedAt;

    await chai
      .request(app)
      .patch(`/api/notes/${targetId}/restore`)
      .set('Authorization', `Bearer ${token}`)
      .send({ deletedAt: firstDeletedAt });

    await new Promise((resolve) => setTimeout(resolve, 5));

    const secondTrash = await chai
      .request(app)
      .patch(`/api/notes/${targetId}/trash`)
      .set('Authorization', `Bearer ${token}`);
    expect(secondTrash).to.have.status(200);
    expect(secondTrash.body.note.deletedAt).to.not.eql(firstDeletedAt);

    const staleDelete = await chai
      .request(app)
      .delete(`/api/notes/${targetId}/permanent`)
      .set('Authorization', `Bearer ${token}`)
      .send({ deletedAt: firstDeletedAt });
    expect(staleDelete).to.have.status(409);

    const stillInTrash = await chai
      .request(app)
      .get('/api/notes/trash')
      .set('Authorization', `Bearer ${token}`);
    expect(stillInTrash.body.map((n) => n._id)).to.include(targetId);

    const confirmedDelete = await chai
      .request(app)
      .delete(`/api/notes/${targetId}/permanent`)
      .set('Authorization', `Bearer ${token}`)
      .send({ deletedAt: secondTrash.body.note.deletedAt });
    expect(confirmedDelete).to.have.status(200);
  });

  it('should bind restore to the confirmed trash entry', async () => {
    const createRes = await chai
      .request(app)
      .post('/api/notes')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Stale Restore Entry', content: 'Stale restore content' });
    expect(createRes).to.have.status(201);
    const targetId = createRes.body._id;

    const firstTrash = await chai
      .request(app)
      .patch(`/api/notes/${targetId}/trash`)
      .set('Authorization', `Bearer ${token}`);
    expect(firstTrash).to.have.status(200);
    const firstDeletedAt = firstTrash.body.note.deletedAt;

    const firstRestore = await chai
      .request(app)
      .patch(`/api/notes/${targetId}/restore`)
      .set('Authorization', `Bearer ${token}`)
      .send({ deletedAt: firstDeletedAt });
    expect(firstRestore).to.have.status(200);

    await new Promise((resolve) => setTimeout(resolve, 5));

    const secondTrash = await chai
      .request(app)
      .patch(`/api/notes/${targetId}/trash`)
      .set('Authorization', `Bearer ${token}`);
    expect(secondTrash).to.have.status(200);
    expect(secondTrash.body.note.deletedAt).to.not.eql(firstDeletedAt);

    const missingTimestamp = await chai
      .request(app)
      .patch(`/api/notes/${targetId}/restore`)
      .set('Authorization', `Bearer ${token}`);
    expect(missingTimestamp).to.have.status(400);

    const staleRestore = await chai
      .request(app)
      .patch(`/api/notes/${targetId}/restore`)
      .set('Authorization', `Bearer ${token}`)
      .send({ deletedAt: firstDeletedAt });
    expect(staleRestore).to.have.status(409);

    const stillInTrash = await chai
      .request(app)
      .get('/api/notes/trash')
      .set('Authorization', `Bearer ${token}`);
    expect(stillInTrash.body.map((n) => n._id)).to.include(targetId);

    const confirmedRestore = await chai
      .request(app)
      .patch(`/api/notes/${targetId}/restore`)
      .set('Authorization', `Bearer ${token}`)
      .send({ deletedAt: secondTrash.body.note.deletedAt });
    expect(confirmedRestore).to.have.status(200);
  });
});
