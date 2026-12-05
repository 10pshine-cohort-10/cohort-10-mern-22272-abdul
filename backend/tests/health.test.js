import chai from 'chai';
import chaiHttp from 'chai-http';
import app from '../server.js';

// Chai ko HTTP requests bhejne ke qabil banayein
chai.use(chaiHttp);
const { expect } = chai;

describe('Health Check API', () => {
  it('should return 200 OK and status ok', (done) => {
    chai.request(app) // <-- Yahan .request(app) directly use kiya hai
      .get('/health')
      .end((err, res) => {
        // Status code 200 hona chahiye
        expect(res).to.have.status(200);
        
        // Response body check karein
        expect(res.body).to.be.an('object');
        expect(res.body).to.have.property('status').eql('ok');
        
        done(); // Test mukammal hone ka signal
      });
  });
});