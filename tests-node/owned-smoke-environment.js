// 入れ子の検証にも終了未確認を伝えるための専用終了コード。
export const UNCONFIRMED_PROCESS_EXIT_CODE = 125;

// 証跡整理の子孫が残っている可能性も呼出し元へ伝える。
export async function runEvidencePrune(run, executable, args, options, report = (message) => process.stderr.write(message)) {
  try { return await run(executable, args, options); }
  catch (error) {
    report(`証跡整理を完了できませんでした ${error.message}\n`);
    return { code: error?.code === 'PROCESS_TREE_TERMINATION_UNCONFIRMED' ? UNCONFIRMED_PROCESS_EXIT_CODE : 1,
      elapsedMs: null, timedOut: false };
  }
}

// 子プロセスの終了を確認できない場合は、所有領域も削除しない。
export async function runOwnedSmoke({ root, createEnvironment, run, executable, args = [], options = {},
  report = (message) => process.stderr.write(message) }) {
  const isolated = createEnvironment(root);
  let failure, unconfirmed = false;
  try {
    const result = await run(executable, args, { ...options, env: isolated.env });
    unconfirmed = result?.code === UNCONFIRMED_PROCESS_EXIT_CODE;
    return result;
  } catch (error) {
    failure = error;
    throw error;
  } finally {
    if (unconfirmed || failure?.code === 'PROCESS_TREE_TERMINATION_UNCONFIRMED') {
      report(`子プロセスの終了が未確認のためテスト領域を保持します ${isolated.root}\n`);
    } else {
      try { isolated.cleanup(); }
      catch (error) {
        report(`テスト領域を清掃できませんでした ${isolated.root}: ${error.message}\n`);
        if (failure) throw new AggregateError([failure, error], 'Smoke execution and cleanup failed.');
        throw error;
      }
    }
  }
}
