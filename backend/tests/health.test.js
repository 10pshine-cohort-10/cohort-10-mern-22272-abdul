import chai from 'chai';
import chaiHttp from 'chai-http';
import app from '../server.js';


chai.use(chaiHttp);
const { expect } = chai;

describe('Health Check API', () => {
  it('should return 200 OK and status ok', (done) => {
    chai.request(app) 
      .get('/health')
      .end((err, res) => {
        
        expect(res).to.have.status(200);
        
        
        expect(res.body).to.be.an('object');
        expect(res.body).to.have.property('status').eql('ok');
        
        done();
      });
  });
});