import { testSaveRepositoryContract } from "../test/saveRepositoryContract";
import { createInMemorySaveRepository } from "./saveRepository";

testSaveRepositoryContract("in-memory", createInMemorySaveRepository);
