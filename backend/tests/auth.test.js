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
    const newUser = {
      name: 'Test User',
      email: 'test@example.com',
      phone: '03001234567',
      password: 'password123'
    };

    chai.request(app)
      .post('/api/auth/signup')
      .send(newUser)
      .end((err, res) => {
        expect(res).to.have.status(201);
        expect(res.body).to.have.property('status').eql('success');
        expect(res.body.user).to.have.property('email').eql('test@example.com');
        done();
      });
  });

  it('should not register a user with an existing email', (done) => {
    const duplicateUser = {
      name: 'Test Duplicate',
      email: 'test@example.com',
      phone: '03001234568',
      password: 'password123'
    };

    chai.request(app)
      .post('/api/auth/signup')
      .send(duplicateUser)
      .end((err, res) => {
        expect(res).to.have.status(400);
        expect(res.body).to.have.property('message').eql('User already exists');
        done();
      });
  });

  it('should login the user and return a token', (done) => {
    const loginData = {
      email: 'test@example.com',
      password: 'password123'
    };

    chai.request(app)
      .post('/api/auth/login')
      .send(loginData)
      .end((err, res) => {
        expect(res).to.have.status(200);
        expect(res.body).to.have.property('token');
        done();
      });
  });

  it('should reject login with wrong password', (done) => {
    const wrongData = {
      email: 'test@example.com',
      password: 'wrongpassword'
    };

    chai.request(app)
      .post('/api/auth/login')
      .send(wrongData)
      .end((err, res) => {
        expect(res).to.have.status(401);
        expect(res.body).to.have.property('message').eql('Invalid email or password');
        done();
      });
  });
});