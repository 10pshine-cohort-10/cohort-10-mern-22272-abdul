import chai from 'chai';
import chaiHttp from 'chai-http';
import app from '../server.js';
import User from '../models/User.js';

chai.use(chaiHttp);
const { expect } = chai;

describe('Auth API Tests', () => {
  before(async () => {
    await User.deleteMany({ email: 'test@example.com' });
  });

  after(async () => {
    await User.deleteMany({ email: 'test@example.com' });
  });

  it('should register a new user successfully (Signup)', (done) => {
    chai.request(app)
      .post('/api/auth/signup')
      .send({ name: 'Test User', email: 'test@example.com', phone: '03001234567', password: 'password123' })
      .end((err, res) => {
        expect(res).to.have.status(201);
        expect(res.body).to.have.property('status').eql('success');
        expect(res.body.user).to.have.property('email').eql('test@example.com');
        done();
      });
  });

  it('should not register a user with an existing email', (done) => {
    chai.request(app)
      .post('/api/auth/signup')
      .send({ name: 'Test Duplicate', email: 'test@example.com', phone: '03001234568', password: 'password123' })
      .end((err, res) => {
        expect(res).to.have.status(400);
        expect(res.body).to.have.property('message').eql('User already exists');
        done();
      });
  });

  it('should reject signup with invalid name (numbers)', (done) => {
    chai.request(app)
      .post('/api/auth/signup')
      .send({ name: 'Ali123', email: 'bad1@example.com', phone: '03001234567', password: 'password123' })
      .end((err, res) => {
        expect(res).to.have.status(400);
        expect(res.body).to.have.property('message').eql('Name should only contain letters and spaces');
        done();
      });
  });

  it('should reject signup with invalid phone', (done) => {
    chai.request(app)
      .post('/api/auth/signup')
      .send({ name: 'Bad Phone', email: 'bad2@example.com', phone: '12345', password: 'password123' })
      .end((err, res) => {
        expect(res).to.have.status(400);
        expect(res.body).to.have.property('message').eql('Please enter a valid 11-digit phone number starting with 03');
        done();
      });
  });

  it('should reject signup with short password', (done) => {
    chai.request(app)
      .post('/api/auth/signup')
      .send({ name: 'Short Pass', email: 'bad3@example.com', phone: '03001234567', password: '123' })
      .end((err, res) => {
        expect(res).to.have.status(400);
        expect(res.body).to.have.property('message').eql('Password must be at least 8 characters long');
        done();
      });
  });

  it('should reject signup with missing phone field', (done) => {
    chai.request(app)
      .post('/api/auth/signup')
      .send({ name: 'No Phone', email: 'bad4@example.com', password: 'password123' })
      .end((err, res) => {
        expect(res).to.have.status(400);
        expect(res.body).to.have.property('message').eql('Name, Email, Phone, and Password must be valid strings');
        done();
      });
  });

  it('should login the user and return a token', (done) => {
    chai.request(app)
      .post('/api/auth/login')
      .send({ email: 'test@example.com', password: 'password123' })
      .end((err, res) => {
        expect(res).to.have.status(200);
        expect(res.body).to.have.property('token');
        done();
      });
  });

  it('should reject login with wrong password', (done) => {
    chai.request(app)
      .post('/api/auth/login')
      .send({ email: 'test@example.com', password: 'wrongpassword' })
      .end((err, res) => {
        expect(res).to.have.status(401);
        expect(res.body).to.have.property('message').eql('Invalid email or password');
        done();
      });
  });
});