import chai from 'chai';
import chaiHttp from 'chai-http';
import app from '../server.js';
import User from '../models/User.js';
import Note from '../models/Note.js';

chai.use(chaiHttp);
const { expect } = chai;

describe('Notes API Tests', () => {
  let token = '';
  let noteId = '';

  before(async () => {
    await User.deleteMany({ email: 'notes_test@example.com' });

    await chai.request(app)
      .post('/api/auth/signup')
      .send({ name: 'Notes Tester', email: 'notes_test@example.com', phone: '03111234567', password: 'password123' });

    const res = await chai.request(app)
      .post('/api/auth/login')
      .send({ email: 'notes_test@example.com', password: 'password123' });

    token = res.body.token;
  });

  after(async () => {
    await User.deleteMany({ email: 'notes_test@example.com' });
    await Note.deleteMany({ title: 'Test Note for API' });
  });

  it('should reject notes access without token', (done) => {
    chai.request(app)
      .get('/api/notes')
      .end((err, res) => {
        expect(res).to.have.status(401);
        done();
      });
  });

  it('should reject notes access with invalid token', (done) => {
    chai.request(app)
      .get('/api/notes')
      .set('Authorization', 'Bearer invalidtoken')
      .end((err, res) => {
        expect(res).to.have.status(401);
        done();
      });
  });

  it('should create a new note', (done) => {
    chai.request(app)
      .post('/api/notes')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Test Note for API', content: 'This is a test content' })
      .end((err, res) => {
        expect(res).to.have.status(201);
        expect(res.body).to.have.property('title').eql('Test Note for API');
        noteId = res.body._id;
        done();
      });
  });

  it('should reject creating a note with empty content', (done) => {
    chai.request(app)
      .post('/api/notes')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Empty Content Note', content: '<p><br></p>' })
      .end((err, res) => {
        expect(res).to.have.status(400);
        expect(res.body).to.have.property('message').eql('Content is required');
        done();
      });
  });

  it('should reject creating a note with empty HTML entity content', (done) => {
    chai.request(app)
      .post('/api/notes')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Entity Note', content: '<p>&nbsp;</p>' })
      .end((err, res) => {
        expect(res).to.have.status(400);
        expect(res.body).to.have.property('message').eql('Content is required');
        done();
      });
  });

  it('should reject creating a note with non-string title', (done) => {
    chai.request(app)
      .post('/api/notes')
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 123, content: 'Valid content' })
      .end((err, res) => {
        expect(res).to.have.status(400);
        expect(res.body).to.have.property('message').eql('Title is required');
        done();
      });
  });

  it('should get all notes for the logged-in user', (done) => {
    chai.request(app)
      .get('/api/notes')
      .set('Authorization', `Bearer ${token}`)
      .end((err, res) => {
        expect(res).to.have.status(200);
        expect(res.body).to.be.an('array');
        expect(res.body.length).to.be.greaterThan(0);
        done();
      });
  });

  it('should reject updating a note with empty content', (done) => {
    chai.request(app)
      .put(`/api/notes/${noteId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Updated Test Note', content: '   ' })
      .end((err, res) => {
        expect(res).to.have.status(400);
        expect(res.body).to.have.property('message').eql('Content is required');
        done();
      });
  });

  it('should update a note', (done) => {
    chai.request(app)
      .put(`/api/notes/${noteId}`)
      .set('Authorization', `Bearer ${token}`)
      .send({ title: 'Updated Test Note', content: 'Updated content' })
      .end((err, res) => {
        expect(res).to.have.status(200);
        expect(res.body).to.have.property('title').eql('Updated Test Note');
        done();
      });
  });

  it('should delete a note', (done) => {
    chai.request(app)
      .delete(`/api/notes/${noteId}`)
      .set('Authorization', `Bearer ${token}`)
      .end((err, res) => {
        expect(res).to.have.status(200);
        expect(res.body).to.have.property('message').eql('Note removed');
        done();
      });
  });
});